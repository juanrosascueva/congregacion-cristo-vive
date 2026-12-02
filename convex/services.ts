import { validServiceDate } from "./serviceDate";
import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction, internalMutation, mutation, query } from "./_generated/server";
import { getUserFromToken } from "./authHelper";
import { churchCampus, requireChurchCampus } from "./churchAccess";
import { logAudit } from "./auditLog";

const scope = { token: v.string(), campusId: v.id("campus"), activityId: v.id("churchActivities") };

export const list = query({
  args: scope,
  handler: async (ctx, args) => {
    const { organization } = await requireChurchCampus(ctx, args.token, args.campusId);
    const activity = await ctx.db.get(args.activityId);
    if (activity?.campusId !== args.campusId || activity.organizationId !== organization._id) return [];
    const shifts = await ctx.db.query("serviceShifts").withIndex("by_activity", q => q.eq("activityId", args.activityId)).take(100);
    return await Promise.all(shifts.map(async shift => ({ ...shift, name: (await ctx.db.get(shift.userId))?.name ?? "Cuenta eliminada" })));
  },
});

export const savePlan = mutation({
  args: { ...scope, plan: v.string() },
  handler: async (ctx, args) => {
    const { organization } = await requireChurchCampus(ctx, args.token, args.campusId);
    const activity = await ctx.db.get(args.activityId);
    if (activity?.campusId !== args.campusId || activity.organizationId !== organization._id ||
        !["service", "rehearsal"].includes(activity.type) || activity.status !== "planned") throw new ConvexError("Actividad no disponible.");
    const plan = args.plan.trim();
    if (plan.length > 8000) throw new ConvexError("El plan admite hasta 8000 caracteres.");
    await ctx.db.patch(activity._id, { servicePlan: plan || undefined });
    await logAudit(ctx, { token: args.token, action: "services.plan", entityType: "churchActivity", entityId: activity._id });
  },
});

export const assign = mutation({
  args: { ...scope, email: v.string(), team: v.string(), duty: v.string() },
  handler: async (ctx, args) => {
    const { organization } = await requireChurchCampus(ctx, args.token, args.campusId);
    const activity = await ctx.db.get(args.activityId);
    if (activity?.campusId !== args.campusId || activity.organizationId !== organization._id ||
        !["service", "rehearsal"].includes(activity.type) || activity.status !== "planned") throw new ConvexError("Actividad no disponible.");
    const user = await ctx.db.query("users").withIndex("by_email", q => q.eq("email", args.email.trim().toLowerCase())).unique();
    if (!user?.isActive) throw new ConvexError("El servidor necesita una cuenta activa.");
    const availability = await ctx.db.query("serviceAvailability").withIndex("by_user_date", q => q.eq("userId", user._id).eq("date", activity.date)).unique();
    if (availability?.available === false) throw new ConvexError("El servidor indicó que no está disponible ese día.");
    const team = args.team.trim(), duty = args.duty.trim();
    if (!team || !duty || team.length > 80 || duty.length > 120) throw new ConvexError("Revisa el equipo y la función.");
    const shifts = await ctx.db.query("serviceShifts").withIndex("by_user", q => q.eq("userId", user._id)).collect();
    for (const shift of shifts) {
      if (shift.state !== "pending" && shift.state !== "confirmed") continue;
      const other = await ctx.db.get(shift.activityId);
      if (other?.status === "planned" && other.date === activity.date &&
          other.startTime < activity.endTime && activity.startTime < other.endTime) {
        throw new ConvexError("La persona ya tiene un turno que coincide con ese horario.");
      }
    }
    const id = await ctx.db.insert("serviceShifts", { activityId: activity._id, userId: user._id, team, duty, state: "pending", notice: "queued" });
    await ctx.scheduler.runAfter(0, internal.services.sendNotice, { id, email: user.email, message: `Tienes un turno para ${activity.title} el ${activity.date}, de ${activity.startTime} a ${activity.endTime}. Equipo: ${team}. Función: ${duty}. Ingresa al aplicativo para responder.` });
    await logAudit(ctx, { token: args.token, action: "services.assign", entityType: "serviceShift", entityId: id });
  },
});

export const cancel = mutation({
  args: { ...scope, shiftId: v.id("serviceShifts") },
  handler: async (ctx, args) => {
    const { organization } = await requireChurchCampus(ctx, args.token, args.campusId);
    const activity = await ctx.db.get(args.activityId);
    const shift = await ctx.db.get(args.shiftId);
    if (activity?.campusId !== args.campusId || activity.organizationId !== organization._id || shift?.activityId !== activity._id) {
      throw new ConvexError("Turno no disponible.");
    }
    await ctx.db.patch(shift._id, { state: "canceled" });
    await logAudit(ctx, { token: args.token, action: "services.cancel", entityType: "serviceShift", entityId: shift._id });
  },
});

export const mine = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const user = await getUserFromToken(ctx, token, true);
    if (!user) return [];
    const shifts = await ctx.db.query("serviceShifts").withIndex("by_user", q => q.eq("userId", user._id)).order("desc").take(50);
    return (await Promise.all(shifts.map(async shift => {
      const activity = await ctx.db.get(shift.activityId);
      const campus = activity && await churchCampus(ctx, activity.campusId);
      return activity && campus?.organization._id === activity.organizationId && activity.status === "planned" ? { ...shift, activity } : null;
    }))).filter(row => row !== null);
  },
});

export const respond = mutation({
  args: { token: v.string(), shiftId: v.id("serviceShifts"), accept: v.boolean() },
  handler: async (ctx, args) => {
    const user = await getUserFromToken(ctx, args.token, true);
    const shift = await ctx.db.get(args.shiftId);
    const activity = shift && await ctx.db.get(shift.activityId);
    const campus = activity && await churchCampus(ctx, activity.campusId);
    if (!user || shift?.userId !== user._id || shift.state !== "pending" ||
        !activity || activity.status !== "planned" || campus?.organization._id !== activity.organizationId) throw new ConvexError("Turno no disponible.");
    await ctx.db.patch(shift._id, { state: args.accept ? "confirmed" : "declined" });
    await logAudit(ctx, { userId: user._id, action: args.accept ? "services.confirm" : "services.decline", entityType: "serviceShift", entityId: shift._id });
  },
});

export const setAvailability = mutation({
  args: { token: v.string(), date: v.string(), available: v.boolean() },
  handler: async (ctx, { token, date, available }) => {
    const user = await getUserFromToken(ctx, token, true);
    if (!user?.isActive) throw new ConvexError("Sesión no disponible.");
    if (!validServiceDate(date)) throw new ConvexError("Revisa la fecha.");
    const row = await ctx.db.query("serviceAvailability").withIndex("by_user_date", q => q.eq("userId", user._id).eq("date", date)).unique();
    if (row) await ctx.db.patch(row._id, { available });
    else await ctx.db.insert("serviceAvailability", { userId: user._id, date, available });
  },
});

export const availability = query({
  args: { token: v.string(), date: v.string(), coordinator: v.optional(v.object({ campusId: v.id("campus"), email: v.string() })) },
  handler: async (ctx, { token, date, coordinator }) => {
    if (coordinator) await requireChurchCampus(ctx, token, coordinator.campusId);
    const user = coordinator
      ? await ctx.db.query("users").withIndex("by_email", q => q.eq("email", coordinator.email.trim().toLowerCase())).unique()
      : await getUserFromToken(ctx, token, true);
    if (!user?.isActive) return null;
    const row = await ctx.db.query("serviceAvailability").withIndex("by_user_date", q => q.eq("userId", user._id).eq("date", date)).unique();
    return row?.available ?? null;
  },
});

export const sendNotice = internalAction({
  args: { id: v.id("serviceShifts"), email: v.string(), message: v.string() },
  handler: async (ctx, { id, email, message }) => {
    let sent = false;
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json", "Idempotency-Key": `shift-${id}` },
        body: JSON.stringify({ from: process.env.FARO_EMAIL_FROM, to: [email], subject: "Nuevo turno en Congregación Cristo Vive", text: message }),
      });
      sent = response.ok;
    } finally {
      await ctx.runMutation(internal.services.recordNotice, { id, sent });
    }
  },
});

export const recordNotice = internalMutation({
  args: { id: v.id("serviceShifts"), sent: v.boolean() },
  handler: async (ctx, { id, sent }) => {
    await ctx.db.patch(id, { notice: sent ? "sent" : "failed" });
  },
});

export const retryNotice = mutation({
  args: { ...scope, shiftId: v.id("serviceShifts") },
  handler: async (ctx, args) => {
    const { organization } = await requireChurchCampus(ctx, args.token, args.campusId);
    const shift = await ctx.db.get(args.shiftId);
    const activity = shift && await ctx.db.get(shift.activityId);
    const user = shift && await ctx.db.get(shift.userId);
    if (!shift || !activity || !user?.isActive || activity._id !== args.activityId || activity.campusId !== args.campusId || activity.organizationId !== organization._id || activity.status !== "planned" || !["pending", "confirmed"].includes(shift.state) || shift.notice === "sent" || shift.notice === "queued") throw new ConvexError("El aviso no se puede reenviar.");
    await ctx.db.patch(shift._id, { notice: "queued" });
    await ctx.scheduler.runAfter(0, internal.services.sendNotice, {
      id: shift._id, email: user.email,
      message: `Tienes un turno para ${activity.title} el ${activity.date}, de ${activity.startTime} a ${activity.endTime}. Equipo: ${shift.team}. Función: ${shift.duty}. Ingresa al aplicativo para responder.`,
    });
    await logAudit(ctx, { token: args.token, action: "services.notice.retry", entityType: "serviceShift", entityId: shift._id });
  },
});

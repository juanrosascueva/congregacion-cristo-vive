import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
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
    const id = await ctx.db.insert("serviceShifts", { activityId: activity._id, userId: user._id, team, duty, state: "pending" });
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

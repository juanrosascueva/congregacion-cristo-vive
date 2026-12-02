import { getUserFromToken } from "./authHelper";
import { ConvexError, v } from "convex/values";
import { mutation, query, type QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { belongsToCampus, churchCampus, requireChurchCampus } from "./churchAccess";
import { logAudit } from "./auditLog";

const campusArgs = { token: v.string(), campusId: v.id("campus") };
const activityArgs = { ...campusArgs, activityId: v.id("churchActivities") };
const activityType = v.union(v.literal("service"), v.literal("cell"), v.literal("class"), v.literal("rehearsal"), v.literal("event"));
const status = v.union(v.literal("present"), v.literal("absent"), v.literal("excused"));
const fields = {
  date: v.string(), startTime: v.string(), endTime: v.string(), title: v.string(),
  type: activityType, place: v.optional(v.string()), groupId: v.optional(v.id("group")),
};

function checkedDate(value: string) {
  const date = new Date(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new ConvexError("La fecha no es válida.");
  }
  return date;
}

function editableFields<T extends { date: string; startTime: string; endTime: string; title: string; place?: string; type: string; groupId?: Id<"group"> }>(args: T) {
  checkedDate(args.date);
  const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  if (!time.test(args.startTime) || !time.test(args.endTime) || args.startTime >= args.endTime) {
    throw new ConvexError("La hora de fin debe ser posterior a la de inicio.");
  }
  const title = args.title.trim();
  const place = args.place?.trim() || undefined;
  if (!title || title.length > 120 || (place?.length ?? 0) > 160) throw new ConvexError("Revisa el título y el lugar de la actividad.");
  return { date: args.date, startTime: args.startTime, endTime: args.endTime, title, place, type: args.type as T["type"], groupId: args.groupId };
}

async function requireGroup(ctx: QueryCtx, campusId: Id<"campus">, groupId: Id<"group">) {
  const group = await ctx.db.get(groupId);
  const ministry = group ? await ctx.db.get(group.ministryId) : null;
  if (!group || ministry?.campusId !== campusId) throw new ConvexError("El grupo debe pertenecer a la sede.");
  return group;
}

async function requireActivity(ctx: QueryCtx, args: { token: string; campusId: Id<"campus">; activityId: Id<"churchActivities"> }) {
  const context = await requireChurchCampus(ctx, args.token, args.campusId);
  const activity = await ctx.db.get(args.activityId);
  if (!activity || activity.campusId !== args.campusId || activity.organizationId !== context.organization._id) {
    throw new ConvexError("Actividad no disponible.");
  }
  return { ...context, activity };
}

export const list = query({
  args: { ...campusArgs, from: v.string(), to: v.string() },
  handler: async (ctx, args) => {
    const { organization } = await requireChurchCampus(ctx, args.token, args.campusId);
    const start = checkedDate(args.from).getTime();
    const end = checkedDate(args.to).getTime();
    if (end < start || end - start > 62 * 86400000) throw new ConvexError("Selecciona un periodo de hasta 63 días.");
    const [activities, meetings] = await Promise.all([
      ctx.db.query("churchActivities").withIndex("by_campus_date", (q) => q
        .eq("organizationId", organization._id).eq("campusId", args.campusId).gte("date", args.from).lte("date", args.to)).take(301),
      ctx.db.query("meetingSessions").withIndex("by_campus_date", (q) => q
        .eq("campusId", args.campusId).gte("date", args.from).lte("date", args.to)).take(301),
    ]);
    return {
      activities: activities.slice(0, 300).sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime)),
      meetings: meetings.slice(0, 300).map(({ _id, date, title, type, status }) => ({ _id, date, title, type, status })),
      truncated: activities.length > 300 || meetings.length > 300,
    };
  },
});

export const groups = query({
  args: campusArgs,
  handler: async (ctx, args) => {
    await requireChurchCampus(ctx, args.token, args.campusId);
    const ministries = await ctx.db.query("ministry").withIndex("by_campusId", (q) => q.eq("campusId", args.campusId)).collect();
    return (await Promise.all(ministries.map(async (ministry) => {
      const groups = await ctx.db.query("group").withIndex("by_ministryId", (q) => q.eq("ministryId", ministry._id)).collect();
      return groups.map(({ _id, name }) => ({ _id, name, ministryName: ministry.name }));
    }))).flat();
  },
});

export const create = mutation({
  args: { ...campusArgs, ...fields, occurrences: v.number(), requestId: v.string() },
  handler: async (ctx, args) => {
    const { organization, user } = await requireChurchCampus(ctx, args.token, args.campusId);
    const payload = editableFields(args);
    if (!Number.isInteger(args.occurrences) || args.occurrences < 1 || args.occurrences > 16) {
      throw new ConvexError("La serie admite entre 1 y 16 fechas semanales.");
    }
    if (!/^[a-f0-9-]{36}$/.test(args.requestId)) throw new ConvexError("Solicitud no válida.");
    if (args.groupId) await requireGroup(ctx, args.campusId, args.groupId);
    const seriesKey = `${user._id}:${args.requestId}`;
    const existing = await ctx.db.query("churchActivities").withIndex("by_series", (q) => q
      .eq("organizationId", organization._id).eq("campusId", args.campusId).eq("seriesKey", seriesKey)).collect();
    if (existing.length) return existing.map((activity) => activity._id);
    const first = checkedDate(args.date).getTime();
    const now = new Date().toISOString();
    const ids = [];
    for (let week = 0; week < args.occurrences; week++) {
      ids.push(await ctx.db.insert("churchActivities", {
        ...payload, date: new Date(first + week * 7 * 86400000).toISOString().slice(0, 10),
        organizationId: organization._id, campusId: args.campusId, seriesKey, status: "planned", createdBy: user._id, createdAt: now,
      }));
    }
    await logAudit(ctx, { token: args.token, action: "calendar.create", entityType: "churchActivity", entityId: ids[0], details: `${ids.length} fechas` });
    return ids;
  },
});

export const update = mutation({
  args: { ...activityArgs, ...fields },
  handler: async (ctx, args) => {
    const { activity } = await requireActivity(ctx, args);
    if (activity.trainingLessonId) throw new ConvexError("Esta clase se gestiona en Formación.");
    if (activity.status === "canceled") throw new ConvexError("La actividad está cancelada.");
    const payload = editableFields(args);
    if (args.groupId) await requireGroup(ctx, args.campusId, args.groupId);
    if (activity.date !== args.date || activity.startTime !== args.startTime || activity.endTime !== args.endTime ||
        activity.type !== args.type || activity.groupId !== args.groupId) {
      const activeShift = await ctx.db.query("serviceShifts").withIndex("by_activity", q => q.eq("activityId", activity._id))
        .filter(q => q.or(q.eq(q.field("state"), "pending"), q.eq(q.field("state"), "confirmed"))).first();
      if (activeShift) throw new ConvexError("Cancela los turnos activos antes de cambiar el horario, grupo o tipo.");
    }
    if ((activity.date !== args.date || activity.groupId !== args.groupId) && await ctx.db.query("activityAttendance")
      .withIndex("by_activity_person", (q) => q.eq("activityId", activity._id)).first()) {
      throw new ConvexError("La actividad ya tiene asistencia. Conserva su fecha y grupo.");
    }
    await ctx.db.patch(activity._id, payload);
    await logAudit(ctx, { token: args.token, action: "calendar.update", entityType: "churchActivity", entityId: activity._id });
  },
});

export const cancel = mutation({
  args: activityArgs,
  handler: async (ctx, args) => {
    const { activity } = await requireActivity(ctx, args);
    if (activity.trainingLessonId) throw new ConvexError("Esta clase se gestiona en Formación.");
    if (activity.status === "canceled") return;
    if (await ctx.db.query("activityAttendance").withIndex("by_activity_person", (q) => q.eq("activityId", activity._id)).first()) {
      throw new ConvexError("No puedes cancelar una actividad que ya tiene asistencia.");
    }
    await ctx.db.patch(activity._id, { status: "canceled" });
    await logAudit(ctx, { token: args.token, action: "calendar.cancel", entityType: "churchActivity", entityId: activity._id });
  },
});

export const roster = query({
  args: activityArgs,
  handler: async (ctx, args) => {
    const { activity, organization } = await requireActivity(ctx, args);
    const marked = await ctx.db.query("activityAttendance").withIndex("by_activity_person", (q) => q.eq("activityId", activity._id)).take(301);
    const rows = await Promise.all(marked.slice(0, 300).map(async (entry) => {
      const person = await ctx.db.get(entry.personId);
      return belongsToCampus(person, organization._id, args.campusId) ?
        { personId: person._id, name: `${person.firstName} ${person.lastName}`, status: entry.status } : null;
    }));
    return { rows: rows.filter((row) => row !== null), truncated: marked.length > 300 };
  },
});

export const mark = mutation({
  args: { ...activityArgs, personId: v.id("people"), status },
  handler: async (ctx, args) => {
    const { activity, organization, user } = await requireActivity(ctx, args);
    const person = await ctx.db.get(args.personId);
    if (activity.trainingLessonId || activity.status !== "planned" || !belongsToCampus(person, organization._id, args.campusId) || person.status !== "active") {
      throw new ConvexError("La persona o la actividad no están disponibles.");
    }
    if (activity.groupId) {
      const membership = await ctx.db.query("cellParticipants").withIndex("by_group_person", (q) =>
        q.eq("groupId", activity.groupId!).eq("personId", person._id)).order("desc").first();
      if (!membership || membership.endedAt) throw new ConvexError("Vincula primero a esta persona al grupo de la actividad.");
    }
    const existing = await ctx.db.query("activityAttendance").withIndex("by_activity_person", (q) =>
      q.eq("activityId", activity._id).eq("personId", person._id)).unique();
    if (existing?.status === args.status) return;
    const patch = { status: args.status, recordedBy: user._id, updatedAt: new Date().toISOString() };
    if (existing) await ctx.db.patch(existing._id, patch);
    else await ctx.db.insert("activityAttendance", { ...patch, activityId: activity._id, personId: person._id });
    await logAudit(ctx, { token: args.token, action: "calendar.attendance", entityType: "churchActivity", entityId: activity._id, sensitivityLevel: "sensitive" });
  },
});

export const setMembership = mutation({
  args: { ...campusArgs, personId: v.id("people"), groupId: v.id("group"), active: v.boolean() },
  handler: async (ctx, args) => {
    const { organization } = await requireChurchCampus(ctx, args.token, args.campusId);
    await requireGroup(ctx, args.campusId, args.groupId);
    const person = await ctx.db.get(args.personId);
    if (!belongsToCampus(person, organization._id, args.campusId) || (args.active && person.status !== "active")) {
      throw new ConvexError("Ficha no disponible.");
    }
    const latest = await ctx.db.query("cellParticipants").withIndex("by_group_person", (q) =>
      q.eq("groupId", args.groupId).eq("personId", person._id)).order("desc").first();
    const isActive = Boolean(latest && !latest.endedAt);
    if (args.active === isActive) return;
    const now = new Date().toISOString();
    if (args.active) await ctx.db.insert("cellParticipants", { groupId: args.groupId, personId: person._id, joinedAt: now });
    else if (latest) await ctx.db.patch(latest._id, { endedAt: now });
    await logAudit(ctx, { token: args.token, action: args.active ? "cell.join" : "cell.leave", entityType: "person", entityId: person._id });
  },
});

export const openCheckin = mutation({
  args: { ...activityArgs, code: v.string() },
  handler: async (ctx, args) => {
    const { activity } = await requireActivity(ctx, args);
    if (activity.status !== "planned" || activity.trainingLessonId || !/^[0-9a-f-]{36}$/.test(args.code)) throw new ConvexError("Actividad no disponible.");
    if (activity.date !== new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10)) throw new ConvexError("El QR solo se habilita el día de la actividad.");
    const row = await ctx.db.query("activityCheckins").withIndex("by_activity", q => q.eq("activityId", activity._id)).unique();
    const now = Date.now();
    if (row && row.expires > now) return row.code;
    const entry = { code: args.code, expires: now + 15 * 60_000 };
    if (row) await ctx.db.patch(row._id, entry);
    else await ctx.db.insert("activityCheckins", { activityId: activity._id, ...entry });
    return entry.code;
  },
});

export const checkIn = mutation({
  args: { token: v.string(), code: v.string() },
  handler: async (ctx, { token, code }) => {
    const user = await getUserFromToken(ctx, token, true);
    const qr = await ctx.db.query("activityCheckins").withIndex("by_code", q => q.eq("code", code)).unique();
    const activity = qr && await ctx.db.get(qr.activityId);
    if (!user?.isActive || !qr || qr.expires <= Date.now() || activity?.status !== "planned" || activity.trainingLessonId) throw new ConvexError("El QR ha vencido o la actividad ya no admite asistencia.");
    if (activity.date !== new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10)) throw new ConvexError("El QR corresponde a otra fecha.");
    const campus = await churchCampus(ctx, activity.campusId);
    const person = await ctx.db.query("people").withIndex("by_portal_user", q => q.eq("portalUserId", user._id)).unique();
    if (campus?.organization._id !== activity.organizationId || !belongsToCampus(person, activity.organizationId, activity.campusId) || person.status !== "active") throw new ConvexError("Necesitas una ficha activa vinculada a tu cuenta en esta sede.");
    if (activity.groupId) {
      const membership = await ctx.db.query("cellParticipants").withIndex("by_group_person", q => q.eq("groupId", activity.groupId!).eq("personId", person._id)).order("desc").first();
      if (!membership || membership.endedAt) throw new ConvexError("Esta actividad es para integrantes del grupo.");
    }
    const existing = await ctx.db.query("activityAttendance").withIndex("by_activity_person", q => q.eq("activityId", activity._id).eq("personId", person._id)).unique();
    if (existing && existing.status !== "present") throw new ConvexError("Ya hay una marca de asistencia. Consulta al coordinador.");
    if (!existing) {
      await ctx.db.insert("activityAttendance", { activityId: activity._id, personId: person._id, status: "present", recordedBy: user._id, updatedAt: new Date().toISOString() });
      await logAudit(ctx, { token, action: "calendar.checkin", entityType: "churchActivity", entityId: activity._id, sensitivityLevel: "sensitive" });
    }
    return activity.title;
  },
});

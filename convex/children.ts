import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { belongsToCampus, requireChurchCampus } from "./churchAccess";
import { logAudit } from "./auditLog";
const scope = { token: v.string(), campusId: v.id("campus") };

export const list = query({
  args: { ...scope, date: v.string() },
  handler: async (ctx, args) => {
    const { organization } = await requireChurchCampus(ctx, args.token, args.campusId);
    const entries = await ctx.db.query("childrenVisits").withIndex("by_campus_date", q => q.eq("campusId", args.campusId).eq("date", args.date)).take(201);
    const rows = await Promise.all(entries.slice(0, 200).map(async entry => {
      const person = await ctx.db.get(entry.personId);
      const collector = await ctx.db.get(entry.collectorId);
      return belongsToCampus(person, organization._id, args.campusId) ? { ...entry, name: person.firstName + " " + person.lastName, collector: collector ? collector.firstName + " " + collector.lastName : "Ficha archivada" } : null;
    }));
    return { rows: rows.filter(row => row !== null), truncated: entries.length > 200 };
  },
});

export const authorized = query({
  args: { ...scope, personId: v.id("people") },
  handler: async (ctx, args) => {
    const { organization } = await requireChurchCampus(ctx, args.token, args.campusId);
    const person = await ctx.db.get(args.personId);
    if (!belongsToCampus(person, organization._id, args.campusId)) return [];
    const links = await ctx.db.query("childrenCollectors").withIndex("by_child", q => q.eq("personId", person._id)).collect();
    return (await Promise.all(links.map(async link => {
      const collector = await ctx.db.get(link.collectorId);
      return belongsToCampus(collector, organization._id, args.campusId) && collector.status === "active" ? { ...link, name: collector.firstName + " " + collector.lastName } : null;
    }))).filter(row => row !== null);
  },
});

export const authorize = mutation({
  args: { ...scope, personId: v.id("people"), collectorId: v.id("people"), allowed: v.boolean() },
  handler: async (ctx, args) => {
    const { organization } = await requireChurchCampus(ctx, args.token, args.campusId);
    for (const id of [args.personId, args.collectorId]) {
      const person = await ctx.db.get(id);
      if (!belongsToCampus(person, organization._id, args.campusId) || person.status !== "active") throw new ConvexError("Selecciona fichas activas de esta sede.");
    }
    if (args.personId === args.collectorId) throw new ConvexError("Selecciona otra persona para el retiro.");
    const row = await ctx.db.query("childrenCollectors").withIndex("by_pair", q => q.eq("personId", args.personId).eq("collectorId", args.collectorId)).unique();
    if (row && !args.allowed) await ctx.db.delete(row._id);
    if (!row && args.allowed) await ctx.db.insert("childrenCollectors", { personId: args.personId, collectorId: args.collectorId });
    await logAudit(ctx, { token: args.token, action: "children.authorization", entityType: "person", entityId: args.personId, sensitivityLevel: "sensitive" });
  },
});

export const enter = mutation({
  args: { ...scope, personId: v.id("people"), collectorId: v.id("people"), activityId: v.id("churchActivities"), room: v.string() },
  handler: async (ctx, args) => {
    const { organization, user } = await requireChurchCampus(ctx, args.token, args.campusId);
    const person = await ctx.db.get(args.personId);
    const collector = await ctx.db.get(args.collectorId);
    const link = await ctx.db.query("childrenCollectors").withIndex("by_pair", q => q.eq("personId", args.personId).eq("collectorId", args.collectorId)).unique();
    if (!belongsToCampus(person, organization._id, args.campusId) || person.status !== "active" || !belongsToCampus(collector, organization._id, args.campusId) || collector.status !== "active" || !link) throw new ConvexError("Revisa la ficha y la autorización de retiro.");
    const activity = await ctx.db.get(args.activityId);
    if (!activity || !activity.childrenService || activity.status !== "planned" || activity.campusId !== args.campusId || activity.organizationId !== organization._id) throw new ConvexError("Selecciona un culto infantil activo.");
    const room = args.room.trim();
    if (!room || room.length > 80) throw new ConvexError("Indica un salón de hasta 80 caracteres.");
    const open = await ctx.db.query("childrenVisits").withIndex("by_person_open", q => q.eq("personId", args.personId).eq("departedAt", undefined)).first();
    if (open) throw new ConvexError("Ya hay una entrada abierta. Registra primero su salida.");
    const now = new Date().toISOString();
    const date = new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10);
    if (activity.date !== date) throw new ConvexError("El culto debe corresponder a la fecha de hoy.");
    const id = await ctx.db.insert("childrenVisits", { campusId: args.campusId, personId: args.personId, collectorId: args.collectorId, activityId: activity._id, room, date, arrivedAt: now, recordedBy: user._id });
    await logAudit(ctx, { token: args.token, action: "children.enter", entityType: "childrenVisit", entityId: id, sensitivityLevel: "sensitive" });
  },
});

export const depart = mutation({
  args: { ...scope, visitId: v.id("childrenVisits"), collectorId: v.id("people"), identityVerified: v.boolean() },
  handler: async (ctx, args) => {
    if (!args.identityVerified) throw new ConvexError("Confirma la verificación presencial de identidad.");
    const { organization, user } = await requireChurchCampus(ctx, args.token, args.campusId);
    const entry = await ctx.db.get(args.visitId);
    if (!entry || entry.campusId !== args.campusId || entry.departedAt) throw new ConvexError("Entrada no disponible.");
    const collector = await ctx.db.get(args.collectorId);
    const link = await ctx.db.query("childrenCollectors").withIndex("by_pair", q => q.eq("personId", entry.personId).eq("collectorId", args.collectorId)).unique();
    if (!link || !belongsToCampus(collector, organization._id, args.campusId) || collector.status !== "active") throw new ConvexError("Esta persona no está autorizada para el retiro.");
    await ctx.db.patch(entry._id, { departedAt: new Date().toISOString(), departedWith: collector._id, releasedBy: user._id });
    await logAudit(ctx, { token: args.token, action: "children.depart", entityType: "childrenVisit", entityId: entry._id, sensitivityLevel: "sensitive" });
  },
});

export const services = query({
  args: { ...scope, from: v.string(), to: v.string() },
  handler: async (ctx, args) => {
    const { organization } = await requireChurchCampus(ctx, args.token, args.campusId);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(args.from) || !/^\d{4}-\d{2}-\d{2}$/.test(args.to) || args.to < args.from || args.to.slice(0, 7) !== args.from.slice(0, 7)) throw new ConvexError("Selecciona un mes válido.");
    const rows = await ctx.db.query("churchActivities").withIndex("by_campus_date", q => q.eq("organizationId", organization._id).eq("campusId", args.campusId).gte("date", args.from).lte("date", args.to)).take(301);
    return rows.filter(row => row.childrenService && row.status === "planned");
  },
});

export const saveService = mutation({
  args: { ...scope, activityId: v.optional(v.id("churchActivities")), title: v.string(), date: v.string(), startTime: v.string(), endTime: v.string(), place: v.string(), materials: v.string() },
  handler: async (ctx, args) => {
    const { organization, user } = await requireChurchCampus(ctx, args.token, args.campusId);
    const title = args.title.trim(), place = args.place.trim(), materials = args.materials.trim();
    const day = new Date(args.date + "T00:00:00Z");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(args.date) || !Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== args.date ||
      !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(args.startTime) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(args.endTime) || args.startTime >= args.endTime ||
      !title || title.length > 120 || place.length > 160 || materials.length > 4000) throw new ConvexError("Revisa los datos del culto infantil.");
    const fields = { title, date: args.date, startTime: args.startTime, endTime: args.endTime, place: place || undefined, childrenMaterials: materials || undefined };
    if (args.activityId) {
      const activity = await ctx.db.get(args.activityId);
      if (!activity?.childrenService || activity.status !== "planned" || activity.organizationId !== organization._id || activity.campusId !== args.campusId) throw new ConvexError("Culto infantil no disponible.");
      if (activity.date !== args.date && await ctx.db.query("childrenVisits").withIndex("by_campus_date", q => q.eq("campusId", args.campusId).eq("date", activity.date)).filter(q => q.eq(q.field("activityId"), activity._id)).first()) throw new ConvexError("El culto ya tiene entradas. Conserva su fecha.");
      await ctx.db.patch(activity._id, fields);
      await logAudit(ctx, { token: args.token, action: "children.service.update", entityType: "churchActivity", entityId: activity._id });
      return;
    }
    const id = await ctx.db.insert("churchActivities", { ...fields, organizationId: organization._id, campusId: args.campusId, type: "service", seriesKey: crypto.randomUUID(), status: "planned", createdBy: user._id, createdAt: new Date().toISOString(), childrenService: true });
    await logAudit(ctx, { token: args.token, action: "children.service.create", entityType: "churchActivity", entityId: id });
  },
});

export const childCard = query({
  args: { ...scope, personId: v.id("people") },
  handler: async (ctx, args) => {
    const { organization } = await requireChurchCampus(ctx, args.token, args.campusId);
    const person = await ctx.db.get(args.personId);
    if (!belongsToCampus(person, organization._id, args.campusId) || person.status !== "active") return null;
    return { name: person.firstName + " " + person.lastName };
  },
});

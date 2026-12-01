import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getUserFromToken } from "./authHelper";

export const list = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const user = await getUserFromToken(ctx, args.token);
    if (!user) return [];
    return await ctx.db.query("campus").collect();
  },
});

export const get = query({
  args: { token: v.string(), id: v.id("campus") },
  handler: async (ctx, args) => {
    const user = await getUserFromToken(ctx, args.token);
    if (!user) return null;
    return await ctx.db.get(args.id);
  },
});

export const create = mutation({
  args: {
    token: v.string(),
    name: v.string(),
    address: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await getUserFromToken(ctx, args.token);
    if (!user || (user.role !== "admin" && user.role !== "pastor" && user.role !== "director")) {
      throw new Error("No autorizado. Solo administradores, pastores y directores pueden crear sedes.");
    }
    const name = args.name.trim();
    if (!name) throw new Error("El nombre de la sede es obligatorio.");
    const duplicate = (await ctx.db.query("campus").collect()).some(c => c.name.toLowerCase() === name.toLowerCase());
    if (duplicate) throw new Error("Ya existe una sede con ese nombre.");
    const id = await ctx.db.insert("campus", {
      name,
      address: args.address?.trim() || undefined,
      createdAt: new Date().toISOString(),
    });
    return id;
  },
});

export const update = mutation({
  args: {
    token: v.string(),
    id: v.id("campus"),
    name: v.optional(v.string()),
    address: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await getUserFromToken(ctx, args.token);
    if (!user || (user.role !== "admin" && user.role !== "pastor" && user.role !== "director")) {
      throw new Error("No autorizado");
    }
    const campus = await ctx.db.get(args.id);
    if (!campus) throw new Error("Sede no encontrada.");
    const patch: Record<string, any> = {};
    if (args.name !== undefined) {
      const name = args.name.trim();
      if (!name) throw new Error("El nombre de la sede es obligatorio.");
      const duplicate = (await ctx.db.query("campus").collect()).some(c => c._id !== args.id && c.name.toLowerCase() === name.toLowerCase());
      if (duplicate) throw new Error("Ya existe otra sede con ese nombre.");
      patch.name = name;
    }
    if (args.address !== undefined) patch.address = args.address.trim() || undefined;
    await ctx.db.patch(args.id, patch);
  },
});

export const remove = mutation({
  args: { token: v.string(), id: v.id("campus") },
  handler: async (ctx, args) => {
    const user = await getUserFromToken(ctx, args.token);
    if (!user || (user.role !== "pastor" && user.role !== "admin")) {
      throw new Error("No autorizado. Solo administradores o pastores pueden eliminar sedes.");
    }
    const ministries = await ctx.db
      .query("ministry")
      .withIndex("by_campusId", q => q.eq("campusId", args.id))
      .collect();
    const [teens, scopes, enrollments, sessions, links] = await Promise.all([
      ctx.db.query("teens").withIndex("by_campusId", q => q.eq("campusId", args.id)).collect(),
      ctx.db.query("userScopes").withIndex("by_campusId", q => q.eq("campusId", args.id)).collect(),
      ctx.db.query("ministryEnrollments").collect().then(rows => rows.filter(row => row.campusId === args.id)),
      ctx.db.query("meetingSessions").collect().then(rows => rows.filter(row => row.campusId === args.id)),
      ctx.db.query("publicRegistrationLinks").collect().then(rows => rows.filter(row => row.campusId === args.id)),
    ]);
    const dependencies = [
      { count: ministries.length, label: "ministerios" },
      { count: teens.length, label: "adolescentes" },
      { count: scopes.length, label: "permisos asignados" },
      { count: enrollments.length, label: "inscripciones" },
      { count: sessions.length, label: "reuniones" },
      { count: links.length, label: "enlaces de registro" },
    ].filter(item => item.count > 0).map(item => `${item.count} ${item.label}`).join(", ");
    // ponytail: block linked deletes instead of cascading so pastoral records remain intact.
    if (dependencies) {
      throw new Error(`No se puede eliminar esta sede porque tiene ${dependencies}. Traslada o elimina esos registros primero.`);
    }
    await ctx.db.delete(args.id);
  },
});

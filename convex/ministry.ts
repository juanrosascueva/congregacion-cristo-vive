import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getUserFromToken } from "./authHelper";

export const list = query({
  args: { token: v.string(), campusId: v.id("campus") },
  handler: async (ctx, args) => {
    const user = await getUserFromToken(ctx, args.token);
    if (!user) return [];
    return await ctx.db
      .query("ministry")
      .withIndex("by_campusId", q => q.eq("campusId", args.campusId))
      .collect();
  },
});

export const get = query({
  args: { token: v.string(), id: v.id("ministry") },
  handler: async (ctx, args) => {
    const user = await getUserFromToken(ctx, args.token);
    if (!user) return null;
    return await ctx.db.get(args.id);
  },
});

export const create = mutation({
  args: {
    token: v.string(),
    campusId: v.id("campus"),
    name: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await getUserFromToken(ctx, args.token);
    if (!user || (user.role !== "admin" && user.role !== "pastor" && user.role !== "director")) {
      throw new Error("No autorizado");
    }
    const id = await ctx.db.insert("ministry", {
      campusId: args.campusId,
      name: args.name,
      createdAt: new Date().toISOString(),
    });
    return id;
  },
});

export const update = mutation({
  args: {
    token: v.string(),
    id: v.id("ministry"),
    name: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await getUserFromToken(ctx, args.token);
    if (!user || (user.role !== "admin" && user.role !== "pastor" && user.role !== "director")) {
      throw new Error("No autorizado");
    }
    if (args.name !== undefined) {
      await ctx.db.patch(args.id, { name: args.name });
    }
  },
});

export const remove = mutation({
  args: { token: v.string(), id: v.id("ministry") },
  handler: async (ctx, args) => {
    const user = await getUserFromToken(ctx, args.token);
    if (!user || (user.role !== "admin" && user.role !== "pastor" && user.role !== "director")) {
      throw new Error("No autorizado");
    }
    const ministry = await ctx.db.get(args.id);
    if (!ministry) throw new Error("Ministerio no encontrado.");
    const groups = await ctx.db
      .query("group")
      .withIndex("by_ministryId", q => q.eq("ministryId", args.id))
      .collect();
    if (groups.length) throw new Error(`No se puede eliminar este ministerio porque tiene ${groups.length} grupos. Elimínalos primero.`);
    const [teens, scopes, enrollments, sessions, links] = await Promise.all([
      ctx.db.query("teens").withIndex("by_ministryId", q => q.eq("ministryId", args.id)).collect(),
      ctx.db.query("userScopes").withIndex("by_ministryId", q => q.eq("ministryId", args.id)).collect(),
      ctx.db.query("ministryEnrollments").collect().then(rows => rows.filter(row => row.ministryId === args.id)),
      ctx.db.query("meetingSessions").collect().then(rows => rows.filter(row => row.ministryId === args.id)),
      ctx.db.query("publicRegistrationLinks").collect().then(rows => rows.filter(row => row.ministryId === args.id)),
    ]);
    const dependencies = [
      { count: teens.length, label: "adolescentes" },
      { count: scopes.length, label: "permisos asignados" },
      { count: enrollments.length, label: "inscripciones" },
      { count: sessions.length, label: "reuniones" },
      { count: links.length, label: "enlaces de registro" },
    ].filter(item => item.count > 0).map(item => `${item.count} ${item.label}`).join(", ");
    if (dependencies) throw new Error(`No se puede eliminar este ministerio porque tiene ${dependencies}. Traslada esos registros primero.`);
    await ctx.db.delete(args.id);
  },
});

import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getUserFromToken } from "./authHelper";
import { logAudit } from "./auditLog";

const permissionIds = new Set([
  "manage_users",
  "manage_settings",
  "write_teens",
  "delete_teens",
  "view_reports",
  "use_ai",
  "view_sensitive_pastoral",
]);
const systemRoleNames = new Set(["Administrador", "Pastor", "Director", "Coordinador", "Líder", "Ayudante"]);

function cleanPermissions(permissions: string[]) {
  const unique = [...new Set(permissions)];
  const invalid = unique.filter(permission => !permissionIds.has(permission));
  if (invalid.length) throw new Error(`Permiso desconocido: ${invalid.join(", ")}`);
  return unique;
}

export const list = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const user = await getUserFromToken(ctx, args.token);
    if (!user) return [];
    return await ctx.db.query("customRoles").collect();
  },
});

export const create = mutation({
  args: {
    token: v.string(),
    name: v.string(),
    permissions: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await getUserFromToken(ctx, args.token);
    if (!user || (user.role !== "admin" && user.role !== "pastor")) {
      throw new Error("No autorizado. Solo administradores o pastores pueden crear roles personalizados.");
    }
    const cleanName = args.name.trim();
    if (!cleanName) throw new Error("El nombre del rol es requerido.");
    const permissions = cleanPermissions(args.permissions);

    const existing = (await ctx.db.query("customRoles").collect())
      .find(role => role.name.toLowerCase() === cleanName.toLowerCase());
    if (existing) throw new Error("Ya existe un rol con ese nombre.");

    const id = await ctx.db.insert("customRoles", {
      name: cleanName,
      permissions,
      createdAt: new Date().toISOString(),
    });
    await logAudit(ctx, {
      token: args.token,
      action: "role.created",
      entityType: "customRole",
      entityId: String(id),
      newValue: { name: cleanName, permissions },
      details: `Rol creado: ${cleanName}`,
    });
    return id;
  },
});

export const update = mutation({
  args: {
    token: v.string(),
    id: v.id("customRoles"),
    name: v.string(),
    permissions: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await getUserFromToken(ctx, args.token);
    if (!user || (user.role !== "admin" && user.role !== "pastor")) {
      throw new Error("No autorizado. Solo administradores o pastores pueden editar roles personalizados.");
    }
    const cleanName = args.name.trim();
    if (!cleanName) throw new Error("El nombre del rol es requerido.");

    const roleDoc = await ctx.db.get(args.id);
    if (!roleDoc) throw new Error("Rol no encontrado.");
    const permissions = cleanPermissions(args.permissions);

    if (systemRoleNames.has(roleDoc.name) && cleanName !== roleDoc.name) {
      throw new Error(`No se permite cambiar el nombre del rol del sistema (${roleDoc.name}).`);
    }

    const existing = (await ctx.db.query("customRoles").collect())
      .find(role => role._id !== args.id && role.name.toLowerCase() === cleanName.toLowerCase());
    if (existing && existing._id !== args.id) {
      throw new Error("Ya existe otro rol con ese nombre.");
    }

    if (cleanName !== roleDoc.name) {
      const [users, scopes] = await Promise.all([
        ctx.db.query("users").collect(),
        ctx.db.query("userScopes").collect(),
      ]);
      for (const assignedUser of users.filter(user => user.role === roleDoc.name)) {
        await ctx.db.patch(assignedUser._id, { role: cleanName });
      }
      for (const scope of scopes.filter(scope => scope.role === roleDoc.name)) {
        await ctx.db.patch(scope._id, { role: cleanName });
      }
    }

    await ctx.db.patch(args.id, {
      name: cleanName,
      permissions,
    });
    await logAudit(ctx, {
      token: args.token,
      action: "role.permission_changed",
      entityType: "customRole",
      entityId: String(args.id),
      previousValue: { name: roleDoc.name, permissions: roleDoc.permissions },
      newValue: { name: cleanName, permissions },
      details: `Rol actualizado: ${cleanName}`,
    });
  },
});

export const remove = mutation({
  args: { token: v.string(), id: v.id("customRoles") },
  handler: async (ctx, args) => {
    const user = await getUserFromToken(ctx, args.token);
    if (!user || (user.role !== "admin" && user.role !== "pastor")) {
      throw new Error("No autorizado. Solo administradores o pastores pueden eliminar roles personalizados.");
    }
    
    const roleDoc = await ctx.db.get(args.id);
    if (!roleDoc) return;

    if (systemRoleNames.has(roleDoc.name)) throw new Error(`No se permite eliminar el rol del sistema (${roleDoc.name}).`);

    const [users, scopes] = await Promise.all([
      ctx.db.query("users").collect(),
      ctx.db.query("userScopes").collect(),
    ]);
    const assignedUsers = users.filter(user => user.role === roleDoc.name).length;
    const assignedScopes = scopes.filter(scope => scope.role === roleDoc.name).length;
    if (assignedUsers || assignedScopes) {
      throw new Error(`No se puede eliminar “${roleDoc.name}”: está asignado a ${assignedUsers} usuarios y ${assignedScopes} ámbitos. Reasigna primero esos usuarios y ámbitos.`);
    }
    
    await ctx.db.delete(args.id);
    await logAudit(ctx, {
      token: args.token,
      action: "role.deleted",
      entityType: "customRole",
      entityId: String(args.id),
      previousValue: { name: roleDoc.name, permissions: roleDoc.permissions },
      details: `Rol eliminado: ${roleDoc.name}`,
    });
  },
});

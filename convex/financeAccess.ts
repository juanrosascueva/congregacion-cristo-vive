import { ConvexError } from "convex/values";
import type { Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { getEffectiveAccess } from "./authz";
import { canManageCampus, CHURCH_SLUG } from "./churchAccess";

export async function financeCampuses(ctx: QueryCtx, token: string) {
  const access = await getEffectiveAccess(ctx, token);
  if (!access) throw new ConvexError("Sesión no disponible.");
  const organization = await ctx.db.query("organizations").withIndex("by_slug", q => q.eq("slug", CHURCH_SLUG)).unique();
  if (!organization) throw new ConvexError("Organización no disponible.");
  const campuses = (await ctx.db.query("campus").collect()).filter(campus =>
    campus.organizationId === organization._id && canManageCampus(access, campus._id)
  );
  return { access, organization, campuses };
}

export async function requireFinanceCampus(ctx: QueryCtx, token: string, campusId: Id<"campus">) {
  const { access, organization, campuses } = await financeCampuses(ctx, token);
  const campus = campuses.find(row => row._id === campusId);
  if (!campus) throw new ConvexError("No tienes acceso a finanzas en esta sede.");
  return { organization, campus, user: access.user };
}

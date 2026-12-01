import { ConvexError } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { getEffectiveAccess, normalizeRole } from "./authz";

export const CHURCH_SLUG = "cristo-vive";
export const VISITOR_NOTICE_VERSION = "2026-12-01";

export function directoryName(firstName: string, lastName: string) {
  return `${firstName} ${lastName}`.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

export function personName(value: string) {
  const name = value.trim().replace(/\s+/g, " ");
  if (!name || name.length > 80 || /[\p{Cc}]/u.test(name)) throw new ConvexError("Escribe un nombre y un apellido válidos.");
  return name;
}

export function contactPhone(value: string) {
  const input = value.trim();
  if (!/^\+?[\d ().-]{7,24}$/.test(input)) throw new ConvexError("Escribe un teléfono válido.");
  const digits = input.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) throw new ConvexError("El teléfono debe contener entre 7 y 15 dígitos.");
  return input.startsWith("+") ? `+${digits}` : digits;
}

export function canManageCampus(
  access: NonNullable<Awaited<ReturnType<typeof getEffectiveAccess>>>,
  campusId: Id<"campus">,
) {
  const role = normalizeRole(access.user.role);
  return access.isGlobal || (role === "coordinador" && access.scopes.some((scope) =>
    scope.campusId === campusId && !scope.ministryId && !scope.groupId &&
    normalizeRole(scope.role) === "coordinador"
  ));
}

export async function churchCampus(ctx: QueryCtx, campusId: Id<"campus">) {
  const campus = await ctx.db.get(campusId);
  if (!campus?.organizationId) return null;
  const organization = await ctx.db.get(campus.organizationId);
  // The existing application is single-organization until all legacy APIs are migrated.
  if (organization?.slug !== CHURCH_SLUG || organization.pilotCampusId !== campusId) return null;
  return { campus, organization };
}

export async function requireChurchCampus(ctx: QueryCtx, token: string, campusId: Id<"campus">) {
  const access = await getEffectiveAccess(ctx, token);
  const context = await churchCampus(ctx, campusId);
  if (!access || !context || !canManageCampus(access, campusId)) {
    throw new ConvexError("No tienes acceso a este módulo en esta sede.");
  }
  return { ...context, user: access.user };
}

export function belongsToCampus(
  person: Doc<"people"> | null,
  organizationId: Id<"organizations">,
  campusId: Id<"campus">,
): person is Doc<"people"> {
  return Boolean(person && person.organizationId === organizationId && person.campusId === campusId);
}

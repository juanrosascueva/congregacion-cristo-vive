import { ConvexError, v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import { mutation, query, type QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { canAccessTeen, getEffectiveAccess, requireAccess } from "./authz";
import { belongsToCampus, canManageCampus, CHURCH_SLUG, churchCampus, contactPhone, directoryName, personName, requireChurchCampus } from "./churchAccess";
import { logAudit } from "./auditLog";

const campusArgs = { token: v.string(), campusId: v.id("campus") };
const personArgs = { ...campusArgs, personId: v.id("people") };
const identity = {
  firstName: v.string(),
  lastName: v.string(),
  primaryPhone: v.optional(v.string()),
  email: v.optional(v.string()),
  birthDate: v.optional(v.string()),
};
const stage = v.union(v.literal("visit"), v.literal("contacted"), v.literal("connected"), v.literal("member"));
const relationship = v.union(v.literal("partner"), v.literal("parent"), v.literal("child"), v.literal("sibling"), v.literal("guardian"), v.literal("dependent"), v.literal("other"));
const inverse = { partner: "partner", parent: "child", child: "parent", sibling: "sibling", guardian: "dependent", dependent: "guardian", other: "other" } as const;
const purpose = v.union(v.literal("contact"), v.literal("email"), v.literal("whatsapp"), v.literal("photo"));

function cleanIdentity(args: { firstName: string; lastName: string; primaryPhone?: string; email?: string }) {
  const firstName = personName(args.firstName);
  const lastName = personName(args.lastName);
  const email = args.email?.trim().toLowerCase() || undefined;
  if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) throw new ConvexError("Escribe un correo válido.");
  return {
    firstName, lastName, directoryName: directoryName(firstName, lastName),
    primaryPhone: args.primaryPhone?.trim() ? contactPhone(args.primaryPhone) : undefined,
    email,
  };
}

function cleanDate(value?: string) {
  if (!value) return undefined;
  const parsed = new Date(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new ConvexError("La fecha no es válida.");
  }
  return value;
}

function localDate() {
  return new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

async function getPerson(ctx: QueryCtx, args: { token: string; campusId: Id<"campus">; personId: Id<"people"> }) {
  const { organization, user } = await requireChurchCampus(ctx, args.token, args.campusId);
  const person = await ctx.db.get(args.personId);
  if (!belongsToCampus(person, organization._id, args.campusId)) throw new ConvexError("Ficha no disponible.");
  return { organization, user, person };
}

function exactName(ctx: QueryCtx, organizationId: Id<"organizations">, campusId: Id<"campus">, name: string) {
  return ctx.db.query("people").withIndex("by_directory_name", (q) =>
    q.eq("organizationId", organizationId).eq("campusId", campusId).eq("directoryName", name)
  );
}

function enrollmentsFor(ctx: QueryCtx, personId: Id<"people">) {
  return ctx.db.query("ministryEnrollments").withIndex("by_personId", (q) => q.eq("personId", personId));
}

export const pilot = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const access = await getEffectiveAccess(ctx, args.token);
    if (!access) return null;
    const org = await ctx.db.query("organizations").withIndex("by_slug", (q) => q.eq("slug", CHURCH_SLUG)).unique();
    if (!org) return null;
    const permitted = (await ctx.db.query("campus").collect()).filter(campus =>
      campus.organizationId === org._id && canManageCampus(access, campus._id)
    );
    const selected = permitted.find(campus => campus._id === org.pilotCampusId) ?? permitted[0];
    return selected ? { campusId: selected._id, campusName: selected.name } : null;
  },
});

export const campuses = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const access = await getEffectiveAccess(ctx, token);
    const organization = await ctx.db.query("organizations").withIndex("by_slug", q => q.eq("slug", CHURCH_SLUG)).unique();
    if (!access || !organization) return [];
    return (await ctx.db.query("campus").collect())
      .filter(campus => campus.organizationId === organization._id && canManageCampus(access, campus._id))
      .map(campus => ({ campusId: campus._id, campusName: campus.name }));
  },
});

export const list = query({
  args: { ...campusArgs, search: v.optional(v.string()), archived: v.optional(v.boolean()), filter: v.optional(v.union(v.literal("unassigned"), v.literal("assigned"), v.literal("member"), v.literal("serving"))), paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    const { organization } = await requireChurchCampus(ctx, args.token, args.campusId);
    const search = args.search?.trim().slice(0, 100);
    const status = args.archived ? "archived" : "active";
    const pagination = { ...args.paginationOpts, numItems: Math.min(50, args.paginationOpts.numItems) };
    const base = search
      ? await ctx.db.query("people").withSearchIndex("search_directory", (q) =>
        q.search("directoryName", directoryName(search, "").trim()).eq("organizationId", organization._id).eq("campusId", args.campusId).eq("status", status)
      )
      : await ctx.db.query("people").withIndex("by_directory", (q) =>
        q.eq("organizationId", organization._id).eq("campusId", args.campusId).eq("status", status)
      ).order("desc");
    const filtered = args.filter === "unassigned" ? base.filter(q => q.eq(q.field("responsibleUserId"), undefined))
      : args.filter === "assigned" ? base.filter(q => q.neq(q.field("responsibleUserId"), undefined))
      : args.filter === "member" ? base.filter(q => q.eq(q.field("integrationStage"), "member"))
      : args.filter === "serving" ? base.filter(q => q.neq(q.field("serviceRoles"), undefined)) : base;
    const result = await filtered.paginate(pagination);
    return { ...result, page: result.page.map(({ _id, firstName, lastName, integrationStage, nextActionDate, birthDate, responsibleUserId, serviceRoles }) =>
      ({ _id, firstName, lastName, integrationStage, nextActionDate, birthDate, hasResponsible: Boolean(responsibleUserId), serviceRoles: serviceRoles ?? [] })) };
  },
});

export const summary = query({
  args: campusArgs,
  handler: async (ctx, args) => {
    const { organization } = await requireChurchCampus(ctx, args.token, args.campusId);
    // ponytail: Counts are capped at 1000 records per sede; use a maintained counter if the directory grows beyond that.
    const people = await ctx.db.query("people").withIndex("by_directory", q =>
      q.eq("organizationId", organization._id).eq("campusId", args.campusId).eq("status", "active")).take(1001);
    return { total: Math.min(people.length, 1000), truncated: people.length > 1000,
      assigned: people.slice(0, 1000).filter(person => person.responsibleUserId).length,
      members: people.slice(0, 1000).filter(person => person.integrationStage === "member").length,
      serving: people.slice(0, 1000).filter(person => person.serviceRoles?.length).length };
  },
});

export const detail = query({
  args: personArgs,
  handler: async (ctx, args) => {
    const access = await getEffectiveAccess(ctx, args.token);
    const context = await churchCampus(ctx, args.campusId);
    if (!access || !context || !canManageCampus(access, args.campusId)) return null;
    const { organization } = context;
    const person = await ctx.db.get(args.personId);
    if (!belongsToCampus(person, organization._id, args.campusId)) return null;
    const [links, consents, enrollments, owner, memberships] = await Promise.all([
      ctx.db.query("familyRelationships").withIndex("by_person", (q) => q.eq("personId", person._id)).take(50),
      ctx.db.query("personConsents").withIndex("by_person", (q) => q.eq("personId", person._id)).order("desc").take(50),
      enrollmentsFor(ctx, person._id).collect(),
      person.responsibleUserId ? ctx.db.get(person.responsibleUserId) : null,
      ctx.db.query("cellParticipants").withIndex("by_person", (q) => q.eq("personId", person._id))
        .filter((q) => q.eq(q.field("endedAt"), undefined)).take(50),
    ]);
    const family = (await Promise.all(links.map(async (link) => {
      const relative = await ctx.db.get(link.relativeId);
      if (!belongsToCampus(relative, organization._id, args.campusId)) return null;
      return { ...link, name: `${relative.firstName} ${relative.lastName}`, status: relative.status };
    }))).filter((link) => link !== null);
    const teenIds = enrollments.filter((entry) => entry.campusId === args.campusId && entry.teenId).map((entry) => entry.teenId!);
    const cells = (await Promise.all(memberships.map(async ({ _id, groupId }) => {
      const group = await ctx.db.get(groupId);
      const ministry = group ? await ctx.db.get(group.ministryId) : null;
      return group && ministry?.campusId === args.campusId ? { _id, groupId, name: group.name } : null;
    }))).filter((cell) => cell !== null);
    return { person, family, consents, cells, teenId: teenIds[0], responsibleName: owner?.name };
  },
});

export const create = mutation({
  args: { ...campusArgs, ...identity, firstVisit: v.optional(v.string()), confirmDuplicate: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const { organization, user } = await requireChurchCampus(ctx, args.token, args.campusId);
    const profile = cleanIdentity(args);
    const possible = await exactName(ctx, organization._id, args.campusId, profile.directoryName).first();
    if (possible && !args.confirmDuplicate) throw new ConvexError("Ya existe una ficha con este nombre. Revísala y confirma si es otra persona.");
    const now = new Date().toISOString();
    const personId = await ctx.db.insert("people", {
      ...profile, organizationId: organization._id, campusId: args.campusId, status: "active",
      firstVisit: cleanDate(args.firstVisit), birthDate: cleanDate(args.birthDate), integrationStage: "visit",
      responsibleUserId: user._id, createdAt: now, updatedAt: now,
    });
    await logAudit(ctx, { token: args.token, action: "people.create", entityType: "person", entityId: personId });
    return personId;
  },
});

export const update = mutation({
  args: {
    ...personArgs, ...identity, firstVisit: v.optional(v.string()), integrationStage: stage,
    nextAction: v.optional(v.string()), nextActionDate: v.optional(v.string()), takeResponsibility: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { person, user } = await getPerson(ctx, args);
    if (person.status === "archived") throw new ConvexError("Restaura la ficha antes de editarla.");
    const nextAction = args.nextAction?.trim();
    const nextActionDate = cleanDate(args.nextActionDate);
    if ((nextAction?.length ?? 0) > 300 || (nextActionDate && !nextAction)) throw new ConvexError("Escribe la próxima acción para asignarle una fecha.");
    const teenEnrollment = await enrollmentsFor(ctx, person._id).filter((q) => q.neq(q.field("teenId"), undefined)).first();
    const identityChanges = teenEnrollment ? undefined : cleanIdentity(args);
    await ctx.db.patch(person._id, {
      ...identityChanges, firstVisit: cleanDate(args.firstVisit), birthDate: cleanDate(args.birthDate), integrationStage: args.integrationStage,
      portalUserId: identityChanges && identityChanges.email !== person.email ? undefined : person.portalUserId,
      nextAction: nextAction || undefined, nextActionDate, updatedAt: new Date().toISOString(),
      responsibleUserId: args.takeResponsibility ? user._id : person.responsibleUserId,
    });
    await logAudit(ctx, { token: args.token, action: "people.update", entityType: "person", entityId: person._id });
  },
});

export const setArchived = mutation({
  args: { ...personArgs, archived: v.boolean() },
  handler: async (ctx, args) => {
    const { person } = await getPerson(ctx, args);
    if (await enrollmentsFor(ctx, person._id).filter((q) => q.neq(q.field("teenId"), undefined)).first()) {
      throw new ConvexError("Gestiona el estado de esta ficha desde Adolescentes.");
    }
    await ctx.db.patch(person._id, { status: args.archived ? "archived" : "active", updatedAt: new Date().toISOString() });
    await logAudit(ctx, { token: args.token, action: args.archived ? "people.archive" : "people.restore", entityType: "person", entityId: person._id });
  },
});

export const addServiceRole = mutation({
  args: { ...personArgs, team: v.string(), duty: v.string() },
  handler: async (ctx, args) => {
    const { person } = await getPerson(ctx, args);
    if (person.status !== "active") throw new ConvexError("Restaura la ficha antes de asignar un cargo.");
    const team = args.team.trim().replace(/\s+/g, " ");
    const duty = args.duty.trim().replace(/\s+/g, " ");
    const roles = person.serviceRoles ?? [];
    if (!team || !duty || team.length > 80 || duty.length > 120) throw new ConvexError("Indica un equipo y un cargo válidos.");
    if (roles.length >= 12) throw new ConvexError("Esta ficha ya tiene 12 cargos. Revisa los cargos vigentes.");
    if (roles.some(role => role.team.toLowerCase() === team.toLowerCase() && role.duty.toLowerCase() === duty.toLowerCase())) throw new ConvexError("Este cargo ya está registrado.");
    await ctx.db.patch(person._id, { serviceRoles: [...roles, { team, duty }], updatedAt: new Date().toISOString() });
    await logAudit(ctx, { token: args.token, action: "people.serviceRole.add", entityType: "person", entityId: person._id });
  },
});

export const removeServiceRole = mutation({
  args: { ...personArgs, team: v.string(), duty: v.string() },
  handler: async (ctx, args) => {
    const { person } = await getPerson(ctx, args);
    const roles = person.serviceRoles ?? [];
    const remaining = roles.filter(role => role.team !== args.team || role.duty !== args.duty);
    if (remaining.length === roles.length) throw new ConvexError("Este cargo ya no está registrado.");
    await ctx.db.patch(person._id, { serviceRoles: remaining.length ? remaining : undefined, updatedAt: new Date().toISOString() });
    await logAudit(ctx, { token: args.token, action: "people.serviceRole.remove", entityType: "person", entityId: person._id });
  },
});

export const setRelationship = mutation({
  args: { ...personArgs, relativeId: v.id("people"), relationship: v.optional(relationship) },
  handler: async (ctx, args) => {
    const { person, organization } = await getPerson(ctx, args);
    const relative = await ctx.db.get(args.relativeId);
    if (!belongsToCampus(relative, organization._id, args.campusId) || relative._id === person._id) throw new ConvexError("Familiar no disponible.");
    if (args.relationship && (person.status !== "active" || relative.status !== "active")) throw new ConvexError("Ambas fichas deben estar activas.");
    const now = new Date().toISOString();
    const pairs = [
      { personId: person._id, relativeId: relative._id, relationship: args.relationship },
      { personId: relative._id, relativeId: person._id, relationship: args.relationship ? inverse[args.relationship] : undefined },
    ];
    for (const pair of pairs) {
      const existing = await ctx.db.query("familyRelationships").withIndex("by_pair", (q) =>
        q.eq("personId", pair.personId).eq("relativeId", pair.relativeId)
      ).unique();
      if (pair.relationship) {
        if (existing) await ctx.db.patch(existing._id, { relationship: pair.relationship });
        else await ctx.db.insert("familyRelationships", { ...pair, relationship: pair.relationship, createdAt: now });
      } else if (existing) await ctx.db.delete(existing._id);
    }
    await logAudit(ctx, { token: args.token, action: args.relationship ? "people.linkFamily" : "people.unlinkFamily", entityType: "person", entityId: person._id });
  },
});

export const recordConsent = mutation({
  args: { ...personArgs, purpose, granted: v.boolean(), policyVersion: v.string() },
  handler: async (ctx, args) => {
    const { person, user } = await getPerson(ctx, args);
    const policyVersion = args.policyVersion.trim();
    if (!policyVersion || policyVersion.length > 60) throw new ConvexError("Indica la versión del aviso de privacidad.");
    const teen = await enrollmentsFor(ctx, person._id).filter((q) => q.neq(q.field("teenId"), undefined)).first();
    if (teen || (args.granted && (person.status === "archived" || (person.birthDate && person.birthDate > adultBirthDate())))) {
      throw new ConvexError("El consentimiento de menores se gestiona desde su expediente.");
    }
    await ctx.db.insert("personConsents", {
      personId: person._id, purpose: args.purpose, granted: args.granted, policyVersion,
      recordedBy: user._id, recordedAt: new Date().toISOString(),
    });
    await logAudit(ctx, { token: args.token, action: args.granted ? "people.grantConsent" : "people.revokeConsent", entityType: "person", entityId: person._id });
  },
});

function adultBirthDate() {
  const now = new Date(`${localDate()}T00:00:00Z`);
  now.setUTCFullYear(now.getUTCFullYear() - 18);
  return now.toISOString().slice(0, 10);
}

export const getByTeen = query({
  args: { teenId: v.id("teens"), token: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const teen = await ctx.db.get(args.teenId);
    if (!teen) return null;
    const access = await requireAccess(ctx, args.token, "helper");
    if (!canAccessTeen(access, teen)) throw new ConvexError("No autorizado");
    const personId = teen.personId;
    const person = personId ? await ctx.db.get(personId) : null;
    const enrollments = personId
      ? await ctx.db
          .query("ministryEnrollments")
          .withIndex("by_personId", (q) => q.eq("personId", personId))
          .collect()
      : [];
    return { person, enrollments };
  },
});

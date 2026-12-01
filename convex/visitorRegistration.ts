import { ConvexError, v } from "convex/values";
import { internalMutation, mutation, query, type QueryCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { belongsToCampus, churchCampus, contactPhone, directoryName, personName, requireChurchCampus, VISITOR_NOTICE_VERSION } from "./churchAccess";
import { logAudit } from "./auditLog";

const campusArgs = { token: v.string(), campusId: v.id("campus") };
const intakeRetention = 30 * 24 * 60 * 60 * 1000;

async function hash(secret: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function activeLink(ctx: QueryCtx, secret: string) {
  if (!/^[a-f0-9]{64}$/.test(secret)) return null;
  const secretHash = await hash(secret);
  const link = await ctx.db.query("visitorLinks").withIndex("by_hash", (q) => q.eq("secretHash", secretHash)).unique();
  if (!link?.enabled || link.expiresAt <= Date.now()) return null;
  const context = await churchCampus(ctx, link.campusId);
  if (!context || context.organization._id !== link.organizationId) return null;
  return { link, campus: context.campus };
}

export const issue = mutation({
  args: campusArgs,
  handler: async (ctx, args) => {
    const { organization } = await requireChurchCampus(ctx, args.token, args.campusId);
    const secret = (crypto.randomUUID() + crypto.randomUUID()).replace(/-/g, "");
    const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
    const id = await ctx.db.insert("visitorLinks", {
      organizationId: organization._id, campusId: args.campusId,
      secretHash: await hash(secret), expiresAt, enabled: true, submissions: 0,
    });
    await logAudit(ctx, { token: args.token, action: "visitorLink.issue", entityType: "visitorLink", entityId: id });
    return { secret, expiresAt };
  },
});

export const links = query({
  args: campusArgs,
  handler: async (ctx, args) => {
    const { organization } = await requireChurchCampus(ctx, args.token, args.campusId);
    const recent = await ctx.db.query("visitorLinks").withIndex("by_campus", (q) => q.eq("campusId", args.campusId)).order("desc").take(25);
    return recent.filter((link) => link.organizationId === organization._id)
      .map(({ _id, expiresAt, enabled, submissions }) => ({ _id, expiresAt, enabled, submissions }));
  },
});

export const revoke = mutation({
  args: { ...campusArgs, linkId: v.id("visitorLinks") },
  handler: async (ctx, args) => {
    const { organization } = await requireChurchCampus(ctx, args.token, args.campusId);
    const link = await ctx.db.get(args.linkId);
    if (!link || link.campusId !== args.campusId || link.organizationId !== organization._id) throw new ConvexError("Enlace no disponible.");
    await ctx.db.patch(link._id, { enabled: false });
    await logAudit(ctx, { token: args.token, action: "visitorLink.revoke", entityType: "visitorLink", entityId: link._id });
  },
});

export const form = query({
  args: { secret: v.string() },
  handler: async (ctx, args) => {
    const current = await activeLink(ctx, args.secret);
    return current ? { campusName: current.campus.name, policyVersion: VISITOR_NOTICE_VERSION } : null;
  },
});

export const submit = mutation({
  args: {
    secret: v.string(), requestId: v.string(), firstName: v.string(), lastName: v.string(),
    phone: v.string(), confirmedAdult: v.boolean(), consent: v.boolean(), policyVersion: v.string(),
  },
  handler: async (ctx, args) => {
    const current = await activeLink(ctx, args.secret);
    if (!current) throw new ConvexError("Este enlace ya no está disponible.");
    if (!args.confirmedAdult || !args.consent || args.policyVersion !== VISITOR_NOTICE_VERSION) {
      throw new ConvexError("Confirma tu mayoría de edad y lee el aviso para continuar.");
    }
    if (!/^[a-f0-9-]{36}$/.test(args.requestId)) throw new ConvexError("Solicitud no válida.");
    const { link } = current;
    const existing = await ctx.db.query("visitorIntake").withIndex("by_link_request", (q) =>
      q.eq("linkId", link._id).eq("requestId", args.requestId)
    ).unique();
    if (existing) return;
    // ponytail: a fixed cap per expiring link limits intake spam; use per-client rate limiting if distributing links more widely.
    if (link.submissions >= 200) throw new ConvexError("El enlace alcanzó su límite. Solicita otro en la sede.");
    const id = await ctx.db.insert("visitorIntake", {
      organizationId: link.organizationId, campusId: link.campusId, linkId: link._id, requestId: args.requestId,
      firstName: personName(args.firstName), lastName: personName(args.lastName), phone: contactPhone(args.phone),
      policyVersion: VISITOR_NOTICE_VERSION, status: "pending", submittedAt: new Date().toISOString(),
      expiresAt: Date.now() + intakeRetention,
    });
    await ctx.scheduler.runAfter(intakeRetention, internal.visitorRegistration.clearExpiredIntake, { id });
    await ctx.db.patch(link._id, { submissions: link.submissions + 1 });
  },
});

export const clearExpiredIntake = internalMutation({
  args: { id: v.id("visitorIntake") },
  handler: async (ctx, args) => {
    const row = await ctx.db.get(args.id);
    if (row?.status === "pending" && row.expiresAt <= Date.now()) {
      await ctx.db.patch(row._id, { status: "discarded", firstName: "", lastName: "", phone: "" });
      await logAudit(ctx, { action: "visitorIntake.expire", entityType: "visitorIntake", entityId: row._id });
    }
  },
});

export const pending = query({
  args: campusArgs,
  handler: async (ctx, args) => {
    const { organization } = await requireChurchCampus(ctx, args.token, args.campusId);
    const rows = await ctx.db.query("visitorIntake").withIndex("by_campus_status", (q) =>
      q.eq("campusId", args.campusId).eq("status", "pending")
    ).filter((q) => q.gt(q.field("expiresAt"), Date.now())).take(40);
    return await Promise.all(rows.filter((row) => row.organizationId === organization._id).map(async (row) => {
      const matches = await ctx.db.query("people").withIndex("by_directory_name", (q) =>
        q.eq("organizationId", organization._id).eq("campusId", args.campusId)
          .eq("directoryName", directoryName(row.firstName, row.lastName))
      ).take(5);
      return {
        _id: row._id, firstName: row.firstName, lastName: row.lastName, phone: row.phone,
        submittedAt: row.submittedAt, matches: matches.map(({ _id, firstName, lastName, status }) => ({ _id, firstName, lastName, status })),
      };
    }));
  },
});

export const review = mutation({
  args: {
    ...campusArgs, intakeId: v.id("visitorIntake"),
    decision: v.union(v.literal("create"), v.literal("link"), v.literal("discard")),
    personId: v.optional(v.id("people")), confirmDuplicate: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { organization, user } = await requireChurchCampus(ctx, args.token, args.campusId);
    const row = await ctx.db.get(args.intakeId);
    if (!row || row.organizationId !== organization._id || row.campusId !== args.campusId) throw new ConvexError("Registro no disponible.");
    if (row.status !== "pending") return row.personId ?? null;
    if (row.expiresAt <= Date.now()) throw new ConvexError("La solicitud venció.");
    if (args.decision === "discard") {
      await ctx.db.patch(row._id, { status: "discarded", firstName: "", lastName: "", phone: "" });
      await logAudit(ctx, { token: args.token, action: "visitorIntake.discard", entityType: "visitorIntake", entityId: row._id });
      return null;
    }
    const name = directoryName(row.firstName, row.lastName);
    const now = new Date().toISOString();
    let personId;
    if (args.decision === "link") {
      const person = args.personId ? await ctx.db.get(args.personId) : null;
      if (!belongsToCampus(person, organization._id, args.campusId) || person.status !== "active" ||
          person.directoryName !== name || !person.primaryPhone || person.primaryPhone.replace(/\D/g, "") !== row.phone.replace(/\D/g, "")) {
        throw new ConvexError("Verifica que el nombre y teléfono de ambas fichas coincidan.");
      }
      const minor = await ctx.db.query("ministryEnrollments").withIndex("by_personId", (q) => q.eq("personId", person._id))
        .filter((q) => q.neq(q.field("teenId"), undefined)).first();
      if (minor) throw new ConvexError("El registro público de adultos no puede vincularse con un expediente de adolescentes.");
      personId = person._id;
    } else {
      const possible = await ctx.db.query("people").withIndex("by_directory_name", (q) =>
        q.eq("organizationId", organization._id).eq("campusId", args.campusId).eq("directoryName", name)
      ).first();
      if (possible && !args.confirmDuplicate) throw new ConvexError("Revisa primero la coincidencia de nombre.");
      personId = await ctx.db.insert("people", {
        organizationId: organization._id, campusId: args.campusId, directoryName: name,
        firstName: row.firstName, lastName: row.lastName, primaryPhone: row.phone,
        firstVisit: new Date(Date.parse(row.submittedAt) - 5 * 60 * 60 * 1000).toISOString().slice(0, 10),
        integrationStage: "visit", responsibleUserId: user._id, status: "active", createdAt: now, updatedAt: now,
      });
    }
    await ctx.db.insert("personConsents", {
      personId, purpose: "contact", granted: true, policyVersion: row.policyVersion, recordedAt: row.submittedAt,
    });
    await ctx.db.patch(row._id, { status: "accepted", personId, firstName: "", lastName: "", phone: "" });
    await logAudit(ctx, { token: args.token, action: "visitorIntake.accept", entityType: "visitorIntake", entityId: row._id });
    return personId;
  },
});

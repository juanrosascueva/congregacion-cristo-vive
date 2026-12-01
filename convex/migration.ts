import { v } from "convex/values";
import { internalMutation } from "./_generated/server";
import { CHURCH_SLUG } from "./churchAccess";

export const configureChurch = internalMutation({
  args: { pilotCampusId: v.id("campus"), enablePilot: v.boolean() },
  handler: async (ctx, args) => {
    const pilot = await ctx.db.get(args.pilotCampusId);
    if (!pilot) throw new Error("Sede piloto no encontrada.");
    const existing = await ctx.db.query("organizations")
      .withIndex("by_slug", (q) => q.eq("slug", CHURCH_SLUG)).unique();
    const organizationId = existing?._id ?? await ctx.db.insert("organizations", {
      slug: CHURCH_SLUG,
      name: "Congregación Cristo Vive",
      createdAt: new Date().toISOString(),
    });
    const campuses = await ctx.db.query("campus").collect();
    for (const campus of campuses) {
      if (!campus.organizationId) await ctx.db.patch(campus._id, { organizationId });
    }
    if (pilot.organizationId && pilot.organizationId !== organizationId) {
      throw new Error("La sede pertenece a otra organización.");
    }
    await ctx.db.patch(organizationId, { pilotCampusId: args.enablePilot ? pilot._id : undefined });
    return { organizationId, pilotEnabled: args.enablePilot, campusCount: campuses.length };
  },
});

export const assignLegacyTeens = internalMutation({
  handler: async (ctx) => {
    const teens = await ctx.db.query("teens").collect();
    const unassigned = teens.filter(t => !t.campusId);

    if (unassigned.length === 0) {
      return { migrated: 0, message: "Todos los teens ya tienen asignación" };
    }

    let campusId = (await ctx.db.query("campus").first())?._id;
    if (!campusId) {
      campusId = await ctx.db.insert("campus", {
        name: "Sede Principal",
        createdAt: new Date().toISOString(),
      });
    }

    let ministryId = await ctx.db
      .query("ministry")
      .withIndex("by_campusId", q => q.eq("campusId", campusId!))
      .first()
      .then(m => m?._id);

    if (!ministryId) {
      ministryId = await ctx.db.insert("ministry", {
        campusId: campusId!,
        name: "Adolescentes",
        createdAt: new Date().toISOString(),
      });
    }

    let groupId = await ctx.db
      .query("group")
      .withIndex("by_ministryId", q => q.eq("ministryId", ministryId!))
      .first()
      .then(g => g?._id);

    if (!groupId) {
      groupId = await ctx.db.insert("group", {
        ministryId: ministryId!,
        name: "Grupo Único",
        createdAt: new Date().toISOString(),
      });
    }

    for (const teen of unassigned) {
      await ctx.db.patch(teen._id, {
        campusId: campusId!,
        ministryId: ministryId!,
        groupId: groupId!,
      });
    }

    return {
      migrated: unassigned.length,
      message: `Asignados ${unassigned.length} teens a Sede Principal > Adolescentes > Grupo Único`,
    };
  },
});

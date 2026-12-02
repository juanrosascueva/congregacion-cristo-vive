import { ConvexError, v } from "convex/values";
import { query, mutation, type QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { getEffectiveAccess } from "./authz";
import { getUserFromToken } from "./authHelper";
import { belongsToCampus, canManageCampus, CHURCH_SLUG, churchCampus, directoryName, requireChurchCampus } from "./churchAccess";
import { logAudit } from "./auditLog";

const campusArgs = { token: v.string(), campusId: v.id("campus") };
const courseArgs = { ...campusArgs, courseId: v.id("trainingCourses") };
const editionArgs = { ...campusArgs, editionId: v.id("trainingEditions") };
const enrollmentArgs = { ...editionArgs, enrollmentId: v.id("trainingEnrollments") };
const attendanceStatus = v.union(v.literal("present"), v.literal("absent"), v.literal("excused"));

function field(value: string, label: string, limit: number) {
  const result = value.trim();
  if (!result || result.length > limit) throw new ConvexError(`Revisa el campo ${label}.`);
  return result;
}

function optionalUrl(value: string | undefined) {
  const text = value?.trim();
  if (!text) return undefined;
  if (text.length > 500 || !/^https:\/\/[^\s/@]+(?:[/?#][^\s]*)?$/i.test(text)) {
    throw new ConvexError("Usa un enlace HTTPS válido para el material.");
  }
  return text;
}

async function courseInCampus(ctx: QueryCtx, courseId: Id<"trainingCourses">, organizationId: Id<"organizations">, campusId: Id<"campus">) {
  const course = await ctx.db.get(courseId);
  if (!course || course.organizationId !== organizationId || course.campusId !== campusId) throw new ConvexError("Curso no disponible.");
  return course;
}

async function editionAccess(ctx: QueryCtx, args: { token: string; campusId: Id<"campus">; editionId: Id<"trainingEditions"> }) {
  const access = await getEffectiveAccess(ctx, args.token);
  const context = await churchCampus(ctx, args.campusId);
  const edition = context ? await ctx.db.get(args.editionId) : null;
  if (!access || !context || !edition || edition.organizationId !== context.organization._id || edition.campusId !== args.campusId ||
      (!canManageCampus(access, args.campusId) && edition.facilitatorId !== access.user._id)) throw new ConvexError("Edición no disponible.");
  return { ...context, edition, user: access.user, manager: canManageCampus(access, args.campusId) };
}

async function myPerson(ctx: QueryCtx, token: string) {
  const user = await getUserFromToken(ctx, token, true);
  if (!user) return null;
  const person = await ctx.db.query("people").withIndex("by_portal_user", (q) => q.eq("portalUserId", user._id)).unique();
  if (!person?.campusId || person.status !== "active") return null;
  const context = await churchCampus(ctx, person.campusId);
  return context && belongsToCampus(person, context.organization._id, context.campus._id) ? person : null;
}

async function lessonRows(ctx: QueryCtx, editionId: Id<"trainingEditions">) {
  const lessons = await ctx.db.query("trainingLessons").withIndex("by_edition", (q) => q.eq("editionId", editionId)).take(51);
  return await Promise.all(lessons.map(async (lesson) => {
    const event = await ctx.db.get(lesson.activityId);
    return { ...lesson, date: event?.date, canceled: !event || event.status === "canceled" };
  }));
}

function progressRows(ctx: QueryCtx, enrollmentId: Id<"trainingEnrollments">) {
  return ctx.db.query("trainingProgress").withIndex("by_enrollment_lesson", (q) => q.eq("enrollmentId", enrollmentId));
}

export const access = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const userAccess = await getEffectiveAccess(ctx, args.token);
    const org = await ctx.db.query("organizations").withIndex("by_slug", (q) => q.eq("slug", CHURCH_SLUG)).unique();
    if (!userAccess || !org) return null;
    const person = await myPerson(ctx, args.token);
    const editions = await ctx.db.query("trainingEditions").withIndex("by_facilitator", q => q.eq("facilitatorId", userAccess.user._id)).take(200);
    for (const campus of await ctx.db.query("campus").collect()) {
      if (campus.organizationId !== org._id) continue;
      const manager = canManageCampus(userAccess, campus._id);
      const facilitator = editions.some(edition => edition.campusId === campus._id && edition.organizationId === org._id);
      const participant = person?.campusId === campus._id;
      if (manager || facilitator || participant) return { campusId: campus._id, campusName: campus.name, manager, facilitator, participant };
    }
    return null;
  },
});

export const campuses = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const access = await getEffectiveAccess(ctx, token);
    const org = await ctx.db.query("organizations").withIndex("by_slug", q => q.eq("slug", CHURCH_SLUG)).unique();
    if (!access || !org) return [];
    const person = await myPerson(ctx, token);
    const editions = await ctx.db.query("trainingEditions").withIndex("by_facilitator", q => q.eq("facilitatorId", access.user._id)).take(200);
    return (await ctx.db.query("campus").collect()).filter(campus => campus.organizationId === org._id).flatMap(campus => {
      const manager = canManageCampus(access, campus._id);
      const facilitator = editions.some(edition => edition.campusId === campus._id && edition.organizationId === org._id);
      const participant = person?.campusId === campus._id;
      return manager || facilitator || participant ? [{ campusId: campus._id, campusName: campus.name, manager, facilitator, participant }] : [];
    });
  },
});

export const list = query({
  args: campusArgs,
  handler: async (ctx, args) => {
    const access = await getEffectiveAccess(ctx, args.token);
    const context = await churchCampus(ctx, args.campusId);
    if (!access || !context) return [];
    const manager = canManageCampus(access, args.campusId);
    const orgId = context.organization._id;
    if (!manager) {
      const assigned = await ctx.db.query("trainingEditions").withIndex("by_facilitator", (q) => q.eq("facilitatorId", access.user._id))
        .filter((q) => q.and(q.eq(q.field("campusId"), args.campusId), q.eq(q.field("organizationId"), orgId))).take(100);
      const courses = await Promise.all([...new Set(assigned.map((edition) => edition.courseId))].map((id) => ctx.db.get(id)));
      return courses.flatMap((course) => course ? [{ ...course, editions: assigned.filter((edition) => edition.courseId === course._id) }] : []);
    }
    const courses = await ctx.db.query("trainingCourses").withIndex("by_campus", (q) => q.eq("organizationId", orgId).eq("campusId", args.campusId)).order("desc").take(100);
    return await Promise.all(courses.map(async (course) => ({
      ...course, editions: await ctx.db.query("trainingEditions").withIndex("by_course", (q) => q.eq("courseId", course._id)).order("desc").take(25),
    })));
  },
});

export const report = query({
  args: { ...campusArgs },
  handler: async (ctx, args) => {
    const { organization } = await requireChurchCampus(ctx, args.token, args.campusId);
    const courses = await ctx.db.query("trainingCourses").withIndex("by_campus", q => q.eq("organizationId", organization._id).eq("campusId", args.campusId)).take(100);
    const rows = [] as Array<{ program: string; school: string; group: string; facilitator: string; participants: number; classes: number; attendance: number; certificates: number }>;
    for (const course of courses) {
      const editions = await ctx.db.query("trainingEditions").withIndex("by_course", q => q.eq("courseId", course._id)).take(25);
      for (const edition of editions) {
        const facilitator = await ctx.db.get(edition.facilitatorId);
        const lessons = await ctx.db.query("trainingLessons").withIndex("by_edition", q => q.eq("editionId", edition._id)).take(51);
        const enrollments = await ctx.db.query("trainingEnrollments").withIndex("by_edition_person", q => q.eq("editionId", edition._id)).take(101);
        const progress = await Promise.all(enrollments.map(enrollment => ctx.db.query("trainingProgress").withIndex("by_enrollment_lesson", q => q.eq("enrollmentId", enrollment._id)).collect()));
        const marks = progress.flat();
        rows.push({ program: course.title, school: course.school, group: edition.name, facilitator: facilitator?.name ?? "Cuenta desactivada", participants: enrollments.length, classes: lessons.length, attendance: marks.length ? Math.round(marks.filter(mark => mark.attendance === "present").length / marks.length * 100) : 0, certificates: enrollments.filter(enrollment => enrollment.certificateCode).length });
      }
    }
    return { rows, totals: { programs: courses.filter(course => !course.archived).length, groups: rows.length, participants: rows.reduce((total, row) => total + row.participants, 0), certificates: rows.reduce((total, row) => total + row.certificates, 0) } };
  },
});

export const saveCourse = mutation({
  args: { ...campusArgs, courseId: v.optional(v.id("trainingCourses")), school: v.string(), title: v.string(), description: v.optional(v.string()), prerequisiteId: v.optional(v.id("trainingCourses")), archived: v.boolean() },
  handler: async (ctx, args) => {
    const { organization } = await requireChurchCampus(ctx, args.token, args.campusId);
    const description = args.description?.trim();
    if ((description?.length ?? 0) > 1000) throw new ConvexError("La descripción admite hasta 1000 caracteres.");
    let prerequisiteId = args.prerequisiteId;
    // A prerequisite chain defines the learning path and must always end.
    for (let depth = 0; prerequisiteId; depth++) {
      if (args.courseId === prerequisiteId || depth >= 30) throw new ConvexError("Revisa el orden de la ruta de aprendizaje.");
      prerequisiteId = (await courseInCampus(ctx, prerequisiteId, organization._id, args.campusId)).prerequisiteId;
    }
    const patch = { school: field(args.school, "escuela", 80), title: field(args.title, "título", 120),
      description: description || undefined, prerequisiteId: args.prerequisiteId, archived: args.archived };
    const existing = args.courseId ? await courseInCampus(ctx, args.courseId, organization._id, args.campusId) : null;
    const id = existing?._id ?? await ctx.db.insert("trainingCourses", {
      ...patch, organizationId: organization._id, campusId: args.campusId, createdAt: new Date().toISOString(),
    });
    if (existing) await ctx.db.patch(id, patch);
    await logAudit(ctx, { token: args.token, action: existing ? "training.course.update" : "training.course.create", entityType: "trainingCourse", entityId: id });
    return id;
  },
});

export const openEdition = mutation({
  args: { ...courseArgs, name: v.string(), facilitatorEmail: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const { organization, user } = await requireChurchCampus(ctx, args.token, args.campusId);
    const course = await courseInCampus(ctx, args.courseId, organization._id, args.campusId);
    if (course.archived) throw new ConvexError("El curso está archivado.");
    const email = args.facilitatorEmail?.trim().toLowerCase();
    const facilitator = email ? await ctx.db.query("users").withIndex("by_email", (q) => q.eq("email", email)).unique() : user;
    if (!facilitator?.isActive || facilitator.role === "member") throw new ConvexError("El facilitador necesita una cuenta activa del equipo.");
    const id = await ctx.db.insert("trainingEditions", {
      organizationId: organization._id, campusId: args.campusId, courseId: course._id, name: field(args.name, "edición", 120),
      facilitatorId: facilitator._id, state: "open", createdAt: new Date().toISOString(),
    });
    await logAudit(ctx, { token: args.token, action: "training.edition.open", entityType: "trainingEdition", entityId: id });
    return id;
  },
});

export const edition = query({
  args: editionArgs,
  handler: async (ctx, args) => {
    const { edition, organization } = await editionAccess(ctx, args);
    const course = await courseInCampus(ctx, edition.courseId, organization._id, args.campusId);
    const [lessons, roster, facilitator] = await Promise.all([
      lessonRows(ctx, edition._id),
      ctx.db.query("trainingEnrollments").withIndex("by_edition_person", (q) => q.eq("editionId", edition._id)).take(101),
      ctx.db.get(edition.facilitatorId),
    ]);
    const participants = (await Promise.all(roster.slice(0, 100).map(async (row) => {
      const person = await ctx.db.get(row.personId);
      return belongsToCampus(person, organization._id, args.campusId) ?
        { ...row, name: `${person.firstName} ${person.lastName}` } : null;
    }))).filter((row) => row !== null);
    return { edition, course, lessons, participants, facilitator: facilitator?.name, truncated: roster.length > 100 };
  },
});

export const addLesson = mutation({
  args: {
    ...editionArgs, title: v.string(), date: v.string(), startTime: v.string(), endTime: v.string(),
    videoUrl: v.optional(v.string()), materialUrl: v.optional(v.string()), evaluation: v.optional(v.string()), passingScore: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { edition, user } = await editionAccess(ctx, args);
    if (edition.state !== "open") throw new ConvexError("La edición está cerrada.");
    if (await ctx.db.query("trainingEnrollments").withIndex("by_edition_person", (q) => q.eq("editionId", edition._id))
      .filter((q) => q.neq(q.field("certificateCode"), undefined)).first()) throw new ConvexError("La edición ya emitió certificados.");
    if ((await lessonRows(ctx, edition._id)).length >= 50) throw new ConvexError("La edición admite hasta 50 clases.");
    const date = new Date(args.date);
    const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(args.date) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== args.date ||
        !time.test(args.startTime) || !time.test(args.endTime) || args.startTime >= args.endTime) {
      throw new ConvexError("Revisa la fecha y el horario de la clase.");
    }
    const title = field(args.title, "título", 120);
    const evaluation = args.evaluation?.trim() || undefined;
    const passingScore = evaluation ? (args.passingScore ?? 70) : undefined;
    if ((evaluation?.length ?? 0) > 2000 || (passingScore !== undefined && (!Number.isInteger(passingScore) || passingScore < 1 || passingScore > 100))) {
      throw new ConvexError("Revisa la consigna y la nota mínima de aprobación.");
    }
    const activityId = await ctx.db.insert("churchActivities", {
      organizationId: edition.organizationId, campusId: edition.campusId, date: args.date, startTime: args.startTime,
      endTime: args.endTime, title, type: "class", seriesKey: crypto.randomUUID(), status: "planned",
      createdBy: user._id, createdAt: new Date().toISOString(),
    });
    const lessonId = await ctx.db.insert("trainingLessons", {
      editionId: edition._id, activityId, title, evaluation, passingScore,
      videoUrl: optionalUrl(args.videoUrl), materialUrl: optionalUrl(args.materialUrl),
    });
    await ctx.db.patch(activityId, { trainingLessonId: lessonId });
    await logAudit(ctx, { token: args.token, action: "training.lesson.create", entityType: "trainingLesson", entityId: lessonId });
    return lessonId;
  },
});

export const searchParticipants = query({
  args: { ...editionArgs, search: v.string() },
  handler: async (ctx, args) => {
    const { organization } = await editionAccess(ctx, args);
    const search = directoryName(args.search.trim().slice(0, 100), "").trim();
    if (search.length < 2) return [];
    const people = await ctx.db.query("people").withSearchIndex("search_directory", (q) => q.search("directoryName", search)
      .eq("organizationId", organization._id).eq("campusId", args.campusId).eq("status", "active")).take(15);
    return people.map(({ _id, firstName, lastName }) => ({ _id, firstName, lastName }));
  },
});

export const enroll = mutation({
  args: { ...editionArgs, personId: v.id("people") },
  handler: async (ctx, args) => {
    const { edition, organization } = await editionAccess(ctx, args);
    const person = await ctx.db.get(args.personId);
    if (edition.state !== "open" || !belongsToCampus(person, organization._id, args.campusId) || person.status !== "active") {
      throw new ConvexError("El participante o la edición no están disponibles.");
    }
    const existing = await ctx.db.query("trainingEnrollments").withIndex("by_edition_person", (q) =>
      q.eq("editionId", edition._id).eq("personId", person._id)).unique();
    if (existing) return existing._id;
    const course = await courseInCampus(ctx, edition.courseId, organization._id, args.campusId);
    if (course.prerequisiteId) {
      const completed = await ctx.db.query("trainingEnrollments").withIndex("by_person_course", (q) =>
        q.eq("personId", person._id).eq("courseId", course.prerequisiteId!)).filter((q) => q.neq(q.field("completedAt"), undefined)).first();
      if (!completed) throw new ConvexError("Completa primero el curso anterior de la ruta.");
    }
    const id = await ctx.db.insert("trainingEnrollments", { editionId: edition._id, courseId: course._id, personId: person._id, joinedAt: new Date().toISOString() });
    await logAudit(ctx, { token: args.token, action: "training.enroll", entityType: "trainingEnrollment", entityId: id });
    return id;
  },
});

export const linkParticipant = mutation({
  args: { ...campusArgs, personId: v.id("people"), email: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const { organization } = await requireChurchCampus(ctx, args.token, args.campusId);
    const person = await ctx.db.get(args.personId);
    if (!belongsToCampus(person, organization._id, args.campusId) || person.status !== "active") throw new ConvexError("Ficha no disponible.");
    const email = args.email?.trim().toLowerCase();
    const user = email ? await ctx.db.query("users").withIndex("by_email", (q) => q.eq("email", email)).unique() : null;
    if (email && (!user?.isActive || person.email?.toLowerCase() !== email)) {
      throw new ConvexError("El correo debe coincidir con la ficha y pertenecer a una cuenta activa.");
    }
    if (user) {
      const previous = await ctx.db.query("people").withIndex("by_portal_user", (q) => q.eq("portalUserId", user._id)).unique();
      if (previous && previous._id !== person._id) throw new ConvexError("La cuenta ya está vinculada con otra ficha.");
    }
    await ctx.db.patch(person._id, { portalUserId: user?._id });
    await logAudit(ctx, { token: args.token, action: "training.linkParticipant", entityType: "person", entityId: person._id, sensitivityLevel: "sensitive" });
  },
});

async function enrollmentInEdition(ctx: QueryCtx, enrollmentId: Id<"trainingEnrollments">, edition: Doc<"trainingEditions">) {
  const enrollment = await ctx.db.get(enrollmentId);
  if (!enrollment || enrollment.editionId !== edition._id) throw new ConvexError("Inscripción no disponible.");
  const person = await ctx.db.get(enrollment.personId);
  if (!belongsToCampus(person, edition.organizationId, edition.campusId)) throw new ConvexError("Inscripción no disponible.");
  return enrollment;
}

export const results = query({
  args: enrollmentArgs,
  handler: async (ctx, args) => {
    const { edition } = await editionAccess(ctx, args);
    const enrollment = await enrollmentInEdition(ctx, args.enrollmentId, edition);
    return { enrollment, progress: await progressRows(ctx, enrollment._id).collect() };
  },
});

export const mark = mutation({
  args: { ...enrollmentArgs, lessonId: v.id("trainingLessons"), attendance: attendanceStatus, score: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const { edition } = await editionAccess(ctx, args);
    const enrollment = await enrollmentInEdition(ctx, args.enrollmentId, edition);
    if (edition.state !== "open" || enrollment.certificateCode) throw new ConvexError("La inscripción está cerrada.");
    const lesson = await ctx.db.get(args.lessonId);
    const activity = lesson ? await ctx.db.get(lesson.activityId) : null;
    if (!lesson || lesson.editionId !== edition._id || activity?.status !== "planned") throw new ConvexError("Clase no disponible.");
    if (args.score !== undefined && (!lesson.evaluation || !Number.isInteger(args.score) || args.score < 0 || args.score > 100)) {
      throw new ConvexError("La calificación debe ser un entero de 0 a 100.");
    }
    const existing = await progressRows(ctx, enrollment._id).filter((q) => q.eq(q.field("lessonId"), lesson._id)).unique();
    const patch = { attendance: args.attendance, score: args.score, reportedAt: new Date().toISOString() };
    if (existing) await ctx.db.patch(existing._id, patch);
    else await ctx.db.insert("trainingProgress", { ...patch, enrollmentId: enrollment._id, lessonId: lesson._id });
    await logAudit(ctx, { token: args.token, action: "training.progress.record", entityType: "trainingEnrollment", entityId: enrollment._id, sensitivityLevel: "sensitive" });
  },
});

export const issueCertificate = mutation({
  args: enrollmentArgs,
  handler: async (ctx, args) => {
    const { edition } = await editionAccess(ctx, args);
    const enrollment = await enrollmentInEdition(ctx, args.enrollmentId, edition);
    if (enrollment.certificateCode) return enrollment.certificateCode;
    if (edition.state !== "closed") throw new ConvexError("Cierra la edición antes de emitir certificados.");
    const lessons = (await lessonRows(ctx, edition._id)).filter((lesson) => !lesson.canceled);
    const progress = await progressRows(ctx, enrollment._id).collect();
    if (!lessons.length || lessons.some((lesson) => !progress.some((mark) =>
      mark.lessonId === lesson._id && mark.attendance === "present" &&
      (lesson.passingScore === undefined || (mark.score ?? -1) >= lesson.passingScore)))) {
      throw new ConvexError("Falta asistencia o aprobación en una de las clases.");
    }
    const certificateCode = crypto.randomUUID();
    await ctx.db.patch(enrollment._id, { certificateCode, completedAt: new Date().toISOString() });
    await logAudit(ctx, { token: args.token, action: "training.certificate.issue", entityType: "trainingEnrollment", entityId: enrollment._id });
    return certificateCode;
  },
});

export const close = mutation({
  args: editionArgs,
  handler: async (ctx, args) => {
    const { edition } = await editionAccess(ctx, args);
    if (edition.state === "closed") return;
    await ctx.db.patch(edition._id, { state: "closed" });
    await logAudit(ctx, { token: args.token, action: "training.edition.close", entityType: "trainingEdition", entityId: edition._id });
  },
});

export const myCourses = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const person = await myPerson(ctx, args.token);
    if (!person) return [];
    const enrollments = await ctx.db.query("trainingEnrollments").withIndex("by_person_course", (q) => q.eq("personId", person._id)).order("desc").take(25);
    return (await Promise.all(enrollments.map(async (enrollment) => {
      const edition = await ctx.db.get(enrollment.editionId);
      const course = await ctx.db.get(enrollment.courseId);
      if (!course || !edition || course.campusId !== person.campusId || course.organizationId !== person.organizationId ||
          edition.campusId !== person.campusId || edition.organizationId !== person.organizationId) return null;
      return { enrollment, title: course.title, school: course.school, edition: edition.name, closed: edition.state === "closed",
        participant: `${person.firstName} ${person.lastName}`, lessons: await lessonRows(ctx, edition._id),
        progress: await progressRows(ctx, enrollment._id).collect() };
    }))).filter((row) => row !== null);
  },
});

export const submitAnswer = mutation({
  args: { token: v.string(), enrollmentId: v.id("trainingEnrollments"), lessonId: v.id("trainingLessons"), answer: v.string() },
  handler: async (ctx, args) => {
    const person = await myPerson(ctx, args.token);
    const enrollment = await ctx.db.get(args.enrollmentId);
    if (!person || enrollment?.personId !== person._id || enrollment.certificateCode) throw new ConvexError("Evaluación no disponible.");
    const lesson = await ctx.db.get(args.lessonId);
    const edition = await ctx.db.get(enrollment.editionId);
    const activity = lesson ? await ctx.db.get(lesson.activityId) : null;
    if (!lesson?.evaluation || lesson.editionId !== edition?._id || edition?.state !== "open" ||
        edition.campusId !== person.campusId || edition.organizationId !== person.organizationId || activity?.status !== "planned") {
      throw new ConvexError("Evaluación no disponible.");
    }
    const existing = await progressRows(ctx, enrollment._id).filter((q) => q.eq(q.field("lessonId"), lesson._id)).unique();
    if (existing?.score !== undefined) throw new ConvexError("La evaluación ya fue calificada.");
    const patch = { answer: field(args.answer, "respuesta", 4000), reportedAt: new Date().toISOString() };
    if (existing) await ctx.db.patch(existing._id, patch);
    else await ctx.db.insert("trainingProgress", { ...patch, enrollmentId: enrollment._id, lessonId: lesson._id });
  },
});

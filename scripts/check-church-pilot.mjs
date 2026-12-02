import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api.js";

// Run against a fresh anonymous local Convex deployment, never the church database.
const cwd = resolve(process.argv[2] ?? ".");
const url = new URL(process.argv[3] ?? "http://127.0.0.1:3210");
assert(["127.0.0.1", "localhost"].includes(url.hostname), "A local Convex URL is required");
const localConfig = JSON.parse(readFileSync(join(cwd, ".convex", "local", "default", "config.json"), "utf-8"));
assert(localConfig.deploymentName?.startsWith("anonymous-"), "Use an anonymous local Convex deployment");
assert.equal(Number(url.port), localConfig.ports.cloud, "Use the port recorded for this anonymous deployment");
const client = new ConvexHttpClient(url.origin, { logger: false });
const admin = new ConvexHttpClient(url.origin, { logger: false });
admin.setAdminAuth(localConfig.adminKey);
const run = (name, args = {}) => admin.function(name, undefined, args);

assert.equal(await client.query(api.users.hasAnyUser), false, "Use a fresh local fixture database");
const email = "pilot@example.invalid";
const password = process.env.CRISTO_VIVE_SYNTHETIC_PASSWORD ?? randomUUID();
await client.mutation(api.users.setupFirstUser, { email, password, name: "Pastor de prueba" });
const { token } = await client.mutation(api.users.login, { email, password });
assert(token);
await client.mutation(api.seed.run, {});
await run("migration:assignLegacyTeens");
const [campus] = await client.query(api.campus.list, { token });
const { _id: campusId } = campus;
const otherCampusId = await client.mutation(api.campus.create, { token, name: "Otra sede de prueba" });
const [teen] = await client.query(api.teens.list, { token });
const oldMarks = await client.query(api.attendance.getByTeen, { token, teenId: teen._id });
assert(oldMarks.length > 0);
await assert.rejects(() => client.query(api.attendance.getByTeen, { teenId: teen._id }));

assert.equal(await client.query(api.people.pilot, { token }), null);
await run("migration:configureChurch", { pilotCampusId: campusId, enablePilot: true });
await run("teens:migratePeopleEnrollments");
const beforeRerun = await client.query(api.people.getByTeen, { token, teenId: teen._id });
await run("teens:migratePeopleEnrollments");
const afterRerun = await client.query(api.people.getByTeen, { token, teenId: teen._id });
assert.deepEqual(afterRerun, beforeRerun);
assert.deepEqual(await client.query(api.attendance.getByTeen, { token, teenId: teen._id }), oldMarks);

const context = { token, campusId };
const helper = { email: "helper@example.invalid", password: randomUUID() };
await client.mutation(api.users.register, { ...helper, token, name: "Ayudante de prueba", role: "helper" });
const restricted = await client.mutation(api.users.login, helper);
const paging = { cursor: null, numItems: 10 };
assert.equal((await client.query(api.people.pilot, { token })).campusId, campusId);
assert.equal(await client.query(api.people.pilot, { token: restricted.token }), null);
assert.deepEqual(await client.query(api.attendance.getByTeen, { token: restricted.token, teenId: teen._id }), []);
await assert.rejects(() => client.query(api.people.list, { token: restricted.token, campusId, paginationOpts: paging }));
await assert.rejects(() => client.query(api.people.list, { token, campusId: otherCampusId, paginationOpts: paging }));

const { secret } = await client.mutation(api.visitorRegistration.issue, context);
const form = await client.query(api.visitorRegistration.form, { secret });
const visit = { secret, requestId: randomUUID(), firstName: "Pilar", lastName: "Prueba", phone: "+51999111222", confirmedAdult: true, consent: true, policyVersion: form.policyVersion };
await assert.rejects(() => client.mutation(api.visitorRegistration.submit, { ...visit, consent: false }));
await client.mutation(api.visitorRegistration.submit, visit);
await client.mutation(api.visitorRegistration.submit, visit);
const pending = await client.query(api.visitorRegistration.pending, context);
assert.equal(pending.length, 1);
const personId = await client.mutation(api.visitorRegistration.review, { ...context, intakeId: pending[0]._id, decision: "create" });
assert.equal(await client.mutation(api.visitorRegistration.review, { ...context, intakeId: pending[0]._id, decision: "create" }), personId);
await assert.rejects(() => client.mutation(api.people.create, { ...context, firstName: "Pílar", lastName: "Prueba" }));
const results = await client.query(api.people.list, { ...context, search: "Pilar", paginationOpts: paging });
assert(results.page.some((person) => person._id === personId));
const [link] = await client.query(api.visitorRegistration.links, context);
await client.mutation(api.visitorRegistration.revoke, { ...context, linkId: link._id });
assert.equal(await client.query(api.visitorRegistration.form, { secret }), null);

const relativeId = beforeRerun.person._id;
await client.mutation(api.people.setRelationship, { ...context, personId, relativeId, relationship: "child" });
assert.equal((await client.query(api.people.detail, { ...context, personId: relativeId })).family[0].relationship, "parent");

const [group] = await client.query(api.churchCalendar.groups, context);
const activity = {
  ...context, date: "2027-01-04", startTime: "17:00", endTime: "18:30",
  title: "Célula de prueba", type: "cell", groupId: group._id, requestId: randomUUID(), occurrences: 3,
};
const ids = await client.mutation(api.churchCalendar.create, activity);
assert.equal(ids.length, 3);
assert.deepEqual(await client.mutation(api.churchCalendar.create, activity), ids);
const { requestId, occurrences, ...editable } = activity;
await client.mutation(api.churchCalendar.update, { ...editable, activityId: ids[1], date: "2027-01-12" });
const mark = { ...context, activityId: ids[1], personId, status: "present" };
await assert.rejects(() => client.mutation(api.churchCalendar.mark, mark));
await client.mutation(api.churchCalendar.setMembership, { ...context, personId, groupId: group._id, active: true });
await client.mutation(api.churchCalendar.mark, mark);
await client.mutation(api.churchCalendar.mark, mark);
assert.equal((await client.query(api.churchCalendar.roster, { ...context, activityId: ids[1] })).rows.length, 1);
await assert.rejects(() => client.mutation(api.churchCalendar.update, { ...editable, activityId: ids[1], date: "2027-01-13" }));
const { activities } = await client.query(api.churchCalendar.list, { ...context, from: "2027-01-01", to: "2027-01-31" });
assert.deepEqual(activities.map(({ date }) => date), ["2027-01-04", "2027-01-12", "2027-01-18"]);

const member = { email: "student@example.invalid", password: randomUUID() };
await client.mutation(api.users.register, { ...member, token, name: "Estudiante de prueba", role: "member" });
const studentId = await client.mutation(api.people.create, { ...context, firstName: "Estudiante", lastName: "De prueba", email: member.email });
await client.mutation(api.training.linkParticipant, { ...context, personId: studentId, email: member.email });
const student = await client.mutation(api.users.login, member);
assert.equal((await client.query(api.users.getMe, { token: student.token })).role, "member");
assert.deepEqual(await client.query(api.campus.list, { token: student.token }), []);

const courseId = await client.mutation(api.training.saveCourse, { ...context, school: "Discipulado", title: "Fundamentos", archived: false });
const advanced = await client.mutation(api.training.saveCourse, { ...context, school: "Discipulado", title: "Servicio", prerequisiteId: courseId, archived: false });
await assert.rejects(() => client.mutation(api.training.saveCourse, { ...context, courseId, school: "Discipulado", title: "Fundamentos", prerequisiteId: advanced, archived: false }));
const editionId = await client.mutation(api.training.openEdition, { ...context, courseId, name: "Piloto", facilitatorEmail: helper.email });
const advancedEdition = await client.mutation(api.training.openEdition, { ...context, courseId: advanced, name: "Piloto" });
await assert.rejects(() => client.mutation(api.training.enroll, { ...context, editionId: advancedEdition, personId: studentId }));
const facilitator = { campusId, editionId, token: restricted.token };
assert.equal((await client.query(api.training.edition, facilitator)).edition._id, editionId);
await assert.rejects(() => client.query(api.training.edition, { ...facilitator, editionId: advancedEdition }));
const lessonId = await client.mutation(api.training.addLesson, {
  ...facilitator, title: "Primera clase", date: "2027-01-18", startTime: "10:00", endTime: "11:00",
  evaluation: "Resume la sesión.", passingScore: 70,
});
const enrollmentId = await client.mutation(api.training.enroll, { ...facilitator, personId: studentId });
const listener = { token: student.token, enrollmentId, lessonId };
assert.equal((await client.query(api.training.myCourses, { token: student.token }))[0].enrollment._id, enrollmentId);
await assert.rejects(() => client.mutation(api.training.submitAnswer, { ...listener, token: restricted.token, answer: "Ajena." }));
await client.mutation(api.training.submitAnswer, { ...listener, answer: "Mi respuesta." });
await assert.rejects(() => client.mutation(api.training.issueCertificate, { ...facilitator, enrollmentId }));
await client.mutation(api.training.mark, { ...facilitator, enrollmentId, lessonId, attendance: "present", score: 92 });
await client.mutation(api.training.close, facilitator);
const certificate = await client.mutation(api.training.issueCertificate, { ...facilitator, enrollmentId });
assert.equal(await client.mutation(api.training.issueCertificate, { ...facilitator, enrollmentId }), certificate);
const [myCourse] = await client.query(api.training.myCourses, { token: student.token });
assert.equal(myCourse.enrollment.certificateCode, certificate);
assert.equal(myCourse.progress[0].answer, "Mi respuesta.");
assert.equal(myCourse.progress[0].score, 92);
assert(await client.mutation(api.training.enroll, { ...context, editionId: advancedEdition, personId: studentId }));
const service = { ...editable, type: "service", groupId: undefined, requestId: randomUUID(), occurrences: 1 };
const [activityId] = await client.mutation(api.churchCalendar.create, service);
const serviceArgs = { ...context, activityId };
await client.mutation(api.services.savePlan, { ...serviceArgs, plan: "Bienvenida y oración" });
const shift = { ...serviceArgs, email: member.email, team: "Bienvenida", duty: "Recepción" };
await client.mutation(api.services.assign, shift);
await assert.rejects(() => client.mutation(api.services.assign, shift));
const [assigned] = await client.query(api.services.mine, { token: student.token });
assert.equal(assigned.activity.servicePlan, "Bienvenida y oración");
await assert.rejects(() => client.mutation(api.services.respond, { token: restricted.token, shiftId: assigned._id, accept: true }));
await client.mutation(api.services.respond, { token: student.token, shiftId: assigned._id, accept: false });
await client.mutation(api.services.assign, shift);
const turns = await client.query(api.services.list, serviceArgs);
assert.equal(turns.filter(row => row.state === "pending").length, 1);
console.log("Church pilot OK: directory, calendar, courses and authorized service shifts.");

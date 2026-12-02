import assert from "node:assert/strict";
import { ConvexHttpClient } from "convex/browser";
assert.ok(process.env.CHECK_CAMPUS_ID, "Define CHECK_CAMPUS_ID para una sede real");
const client = new ConvexHttpClient(process.env.CHECK_CONVEX_URL || "https://honorable-moose-495.convex.cloud");
await assert.rejects(
  client.query("children:list", { token: "invalid-check-session", campusId: process.env.CHECK_CAMPUS_ID, date: "2026-12-02" }),
  error => error.data === "No tienes acceso a este módulo en esta sede.",
);
console.log("Acceso a registros infantiles sin sesion rechazado");

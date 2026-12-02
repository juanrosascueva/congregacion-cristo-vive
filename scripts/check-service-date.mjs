import assert from "node:assert/strict";
import { validServiceDate } from "../convex/serviceDate.ts";

assert.equal(validServiceDate("2028-02-29"), true);
for (const date of ["2026-02-29", "2026-04-31", "invalid", "2026-2-5"]) {
  assert.equal(validServiceDate(date), false, date);
}

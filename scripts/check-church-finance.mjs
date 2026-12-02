import assert from "node:assert/strict";
import {ConvexHttpClient} from "convex/browser";
const c=new ConvexHttpClient("https://honorable-moose-495.convex.cloud");
for (const endpoint of ["churchFinance:inventory","churchFinance:ledger"]) {
 const args=endpoint.endsWith("ledger")?{token:"invalid",campusId:process.env.CHECK_CAMPUS_ID,from:"2026-12-01",to:"2026-12-31"}:{token:"invalid",campusId:process.env.CHECK_CAMPUS_ID};
 await assert.rejects(c.query(endpoint,args), e=>Boolean(e));
}
console.log("Consultas sin sesión rechazadas");

import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const registry = readFileSync("convex/mcpTools.ts", "utf8");
const publicSection = registry.match(/const entries:[\s\S]*?= \[([\s\S]*?)\r?\n\];/)?.[1] ?? "";
const entries = [...publicSection.matchAll(/\["([^"\n]+)", "(query|mutation|action)"\]/g)];
const gatedSection = registry.match(/const adminOnlyEntries:[\s\S]*?= \[([\s\S]*?)\r?\n\];/)?.[1] ?? "";
const gated = new Set([...gatedSection.matchAll(/\["([^"\n]+)", "(?:query|mutation|action)"\]/g)].map(match => match[1]));
const tokenSection = registry.match(/const tokenAware = new Set\(\[([\s\S]*?)\r?\n\]\);/)?.[1] ?? "";
const tokenAware = new Set([...tokenSection.matchAll(/"([^"\n]+)"/g)].map(match => match[1]));
const paths = new Set(entries.map(([_, path]) => path));
const intentionallyExcluded = new Set([
  "mcp.authenticate", "seed.run", "users.register", "users.login", "users.logout", "users.getMe", "users.setupFirstUser", "users.hasAnyUser",
  "users.migrateEmailsToLowerCase", "users.createMcpToken", "users.listMcpTokens", "users.revokeMcpToken",
  "teens.getPublicRegistrationLink", "teens.listPublicRegistrationCampuses", "teens.listPublicRegistrationMinistries",
  "teens.listPublicRegistrationGroups", "teens.submitPublicRegistration",
  "passwordReset.requestPasswordReset", "passwordReset.completePasswordReset",
  "visitorRegistration.form", "visitorRegistration.submit", "visitorRegistration.issue", "visitorRegistration.links",
  "visitorRegistration.revoke", "visitorRegistration.pending", "visitorRegistration.review",
  "training.linkParticipant", "training.results", "training.myCourses", "training.submitAnswer",
]);
function takesToken(args, source, visited = new Set()) {
  if (/token\s*:\s*v\.(?:optional\(\s*v\.)?string/.test(args)) return true;
  for (const [, name] of args.matchAll(/(?:\.\.\.|^\s*)(\w+)/g)) {
    if (visited.has(name)) continue;
    visited.add(name);
    const declaration = source.match(new RegExp(`^const ${name} = (\\{[^}]*\\});`, "m"))?.[1];
    if (declaration && takesToken(declaration, source, visited)) return true;
  }
  return false;
}
assert(entries.length > 80, `Expected broad MCP coverage, found ${entries.length} tools`);
assert.equal(paths.size, entries.length, "MCP tool paths must be unique");

for (const [, path, kind] of entries) {
  const [module, operation] = path.split(".");
  const source = readFileSync(join("convex", `${module}.ts`), "utf8");
  const declaration = new RegExp(`export const ${operation}\\s*=\\s*(${kind})\\s*\\(`);
  assert(declaration.test(source), `${path} must be an exported public ${kind}`);
  const start = source.indexOf(`export const ${operation} =`);
  const next = source.indexOf("\nexport const ", start + 1);
  const body = source.slice(start, next < 0 ? source.length : next);
  const hasTokenArg = takesToken(body.match(/args:\s*(\{[\s\S]*?\}\s*,|\w+\s*,)/)?.[1] ?? body, source);
  assert.equal(tokenAware.has(path), hasTokenArg, `${path} token schema classification is stale`);
  assert(hasTokenArg || gated.has(path), `${path} without a token argument must be admin-gated`);
}

for (const file of readdirSync("convex").filter(name => name.endsWith(".ts"))) {
  const source = readFileSync(join("convex", file), "utf8");
  for (const match of source.matchAll(/^export const (\w+)\s*=\s*(query|mutation|action)\s*\(/gm)) {
    const path = `${file.slice(0, -3)}.${match[1]}`;
    assert(paths.has(path) || intentionallyExcluded.has(path), `${path} is missing from the MCP registry or its exclusion list`);
  }
  for (const match of source.matchAll(/^export const (\w+)\s*=\s*(internalQuery|internalMutation|internalAction)\s*\(/gm)) {
    assert(!paths.has(`${file.slice(0, -3)}.${match[1]}`), "Internal Convex functions must never be exposed through MCP");
  }
}

console.log(`MCP allowlist OK: ${entries.length} tools`);

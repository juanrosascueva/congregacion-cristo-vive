import assert from "node:assert/strict";
import { createResetToken, hashResetToken } from "../convex/passwordResetCrypto.ts";

const first = createResetToken();
const second = createResetToken();
assert.match(first, /^[a-f0-9]{64}$/);
assert.notEqual(first, second);

const digest = await hashResetToken(first);
assert.match(digest, /^[a-f0-9]{64}$/);
assert.notEqual(digest, first);
assert.equal(await hashResetToken(first), digest);
assert.notEqual(await hashResetToken(second), digest);

console.log("Password reset token self-check passed.");

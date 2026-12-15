import assert from "node:assert/strict";
import { randomBytes, scryptSync } from "node:crypto";
import test from "node:test";
import { hashPassword, verifyPassword } from "../src/passwords.js";

test("verifies hashes generated in the current format", async () => {
  const password = "a secure test password";
  const hash = await hashPassword(password);

  assert.equal(await verifyPassword(password, hash), true);
  assert.equal(await verifyPassword("incorrect password", hash), false);
});

test("verifies existing scrypt hashes stored as hex", async () => {
  const password = "a secure test password";
  const salt = randomBytes(16);
  const derivedKey = scryptSync(password, salt, 64);
  const legacyHash = `scrypt:${salt.toString("hex")}:${derivedKey.toString("hex")}`;

  assert.equal(await verifyPassword(password, legacyHash), true);
  assert.equal(await verifyPassword("incorrect password", legacyHash), false);
});

test("rejects malformed or unsupported password hashes", async () => {
  assert.equal(await verifyPassword("any password", "plain-text"), false);
  assert.equal(await verifyPassword("any password", "scrypt:xyz:xyz"), false);
});

import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCallback);

export async function hashPassword(password) {
  const salt = randomBytes(16).toString("base64url");
  const hash = await scrypt(password, salt, 64);
  return `scrypt$${salt}$${Buffer.from(hash).toString("base64url")}`;
}

export async function verifyPassword(password, storedHash) {
  const encoded = String(storedHash);
  let salt;
  let expected;

  if (encoded.startsWith("scrypt:")) {
    const [, saltHex, hashHex] = encoded.split(":");
    if (
      !saltHex ||
      !hashHex ||
      !/^(?:[0-9a-f]{2})+$/i.test(saltHex) ||
      !/^(?:[0-9a-f]{2})+$/i.test(hashHex)
    ) {
      return false;
    }
    salt = Buffer.from(saltHex, "hex");
    expected = Buffer.from(hashHex, "hex");
  } else {
    const [algorithm, saltBase64, hashBase64] = encoded.split("$");
    if (algorithm !== "scrypt" || !saltBase64 || !hashBase64) return false;
    salt = saltBase64;
    expected = Buffer.from(hashBase64, "base64url");
  }

  const saltLength = Buffer.isBuffer(salt) ? salt.length : Buffer.byteLength(salt);
  if (saltLength < 8 || saltLength > 64 || expected.length !== 64) return false;
  const actualHash = Buffer.from(await scrypt(password, salt, 64));
  return actualHash.length === expected.length && timingSafeEqual(actualHash, expected);
}

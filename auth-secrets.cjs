const { createHash, randomBytes, scryptSync, timingSafeEqual } = require("node:crypto");
const { Buffer } = require("node:buffer");

function sha(value) {
  return createHash("sha256").update(value).digest("hex");
}

function randomToken() {
  return randomBytes(32).toString("base64url");
}

function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  return `scrypt$${salt}$${scryptSync(password, salt, 64).toString("hex")}`;
}

function verifyPassword(password, encoded) {
  const match = typeof encoded === "string" && /^scrypt\$([0-9a-f]{32})\$([0-9a-f]{128})$/i.exec(encoded);
  if (typeof password !== "string" || !match) return false;
  const [, salt, digest] = match;
  return timingSafeEqual(scryptSync(password, salt, 64), Buffer.from(digest, "hex"));
}

module.exports = { sha, randomToken, hashPassword, verifyPassword };

import { createHash, randomBytes } from "node:crypto";
import { AuthTokenModel } from "../models/authtoken.model.js";

export function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

// random secret that we send to the user; we store only its hash
export function generateSecret() {
  return randomBytes(32).toString("hex");
}

// create a verify / reset token. Old unused tokens of the same type are removed.
export async function createAuthToken(userId, type, ttlMinutes) {
  await AuthTokenModel.deleteMany({ userId, type, usedAt: null });
  const token = generateSecret();
  await AuthTokenModel.create({
    userId,
    type,
    tokenHash: sha256(token),
    expiresAt: new Date(Date.now() + ttlMinutes * 60 * 1000),
  });
  return token;
}

// use a token ONCE. The update is atomic, so two requests cannot both use it.
export async function consumeAuthToken(token, type) {
  const doc = await AuthTokenModel.findOneAndUpdate(
    { tokenHash: sha256(token), type, usedAt: null, expiresAt: { $gt: new Date() } },
    { usedAt: new Date() }
  );
  return doc ? doc.userId : null;
}

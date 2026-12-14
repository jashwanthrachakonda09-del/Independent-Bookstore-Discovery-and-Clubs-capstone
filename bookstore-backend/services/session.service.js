import { env } from "../config.js";
import { SessionModel } from "../models/session.model.js";
import { generateSecret, sha256 } from "./token.service.js";

// create a new session; returns the raw id that goes into the cookie
export async function createSession(userId, userAgent) {
  const sid = generateSecret();
  const csrfToken = generateSecret();
  await SessionModel.create({
    sessionHash: sha256(sid),
    csrfToken,
    userId,
    userAgent,
    expiresAt: new Date(Date.now() + env.sessionTtlHours * 60 * 60 * 1000),
  });
  return { sid, csrfToken };
}

export async function findValidSession(sid) {
  return SessionModel.findOne({ sessionHash: sha256(sid), expiresAt: { $gt: new Date() } });
}

export async function destroySession(sid) {
  await SessionModel.deleteOne({ sessionHash: sha256(sid) });
}

// used on password reset / change: logs the user out everywhere
export async function destroyAllUserSessions(userId) {
  await SessionModel.deleteMany({ userId });
}

export function setSessionCookie(res, sid) {
  res.cookie(env.cookieName, sid, {
    httpOnly: true, // JavaScript in the browser cannot read it
    secure: env.isProduction, // only over HTTPS in production
    sameSite: env.cookieSameSite,
    maxAge: env.sessionTtlHours * 60 * 60 * 1000,
    path: "/",
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(env.cookieName, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: env.cookieSameSite,
    path: "/",
  });
}

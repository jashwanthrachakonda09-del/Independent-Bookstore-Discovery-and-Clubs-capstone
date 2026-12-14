import { timingSafeEqual } from "node:crypto";
import { env } from "../config.js";
import { AppError } from "./error.middleware.js";

const SAFE_METHODS = ["GET", "HEAD", "OPTIONS"];

// CSRF = another website tricking your browser into sending a request WITH your cookie.
// Defence: every changing request (POST/PATCH/DELETE) must also send the secret
// "x-csrf-token" header, which another website cannot read.
export function csrfProtection(req, res, next) {
  if (SAFE_METHODS.includes(req.method)) return next();

  // extra check: browsers always send the Origin header on cross-site POSTs
  const origin = req.get("origin");
  if (origin && !env.clientUrls.includes(origin)) {
    throw new AppError(403, "Origin not allowed");
  }

  // no session cookie -> nothing to forge (login, register ... are public)
  if (!req.session) return next();

  const sent = Buffer.from(req.get("x-csrf-token") || "");
  const expected = Buffer.from(req.session.csrfToken);
  if (sent.length !== expected.length || !timingSafeEqual(sent, expected)) {
    throw new AppError(403, "Invalid or missing CSRF token");
  }
  next();
}

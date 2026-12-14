import { env } from "../config.js";
import { UserModel } from "../models/user.model.js";
import { findValidSession } from "../services/session.service.js";
import { AppError } from "./error.middleware.js";

// runs on EVERY request: if the cookie holds a valid session, attach req.user
export async function loadSession(req, res, next) {
  req.user = null;
  req.session = null;
  const sid = req.cookies?.[env.cookieName];
  if (sid) {
    const session = await findValidSession(sid);
    if (session) {
      const user = await UserModel.findById(session.userId);
      if (user && user.status === "active") {
        req.user = user;
        req.session = session;
      }
    }
  }
  next();
}

// must be logged in
export function requireAuth(req, res, next) {
  if (!req.user) throw new AppError(401, "Please login first");
  next();
}

// must be logged in AND have one of the given roles (deny by default)
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) throw new AppError(401, "Please login first");
    if (!roles.includes(req.user.role)) throw new AppError(403, "You are not allowed to do this");
    next();
  };
}

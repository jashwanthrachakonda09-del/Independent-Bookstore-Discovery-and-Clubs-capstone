import express from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { env } from "../config.js";
import { UserModel } from "../models/user.model.js";
import { AppError } from "../middleware/error.middleware.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { authEmailLimiter, loginLimiter } from "../middleware/rate-limit.middleware.js";
import { createAuthToken, consumeAuthToken } from "../services/token.service.js";
import { sendMail } from "../services/mail.service.js";
import {
  createSession,
  destroySession,
  destroyAllUserSessions,
  setSessionCookie,
  clearSessionCookie,
} from "../services/session.service.js";

export const authRouter = express.Router();

// ---------- validation rules (zod) ----------
const passwordRule = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(72, "Password is too long")
  .regex(/[A-Za-z]/, "Password needs a letter")
  .regex(/[0-9]/, "Password needs a number");

const registerSchema = z.object({
  name: z.string().trim().min(2).max(60),
  email: z.string().trim().toLowerCase().email(),
  password: passwordRule,
});
const tokenSchema = z.object({ token: z.string().min(10) });
const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});
const forgotSchema = z.object({ email: z.string().trim().toLowerCase().email() });
const resetSchema = z.object({ token: z.string().min(10), newPassword: passwordRule });
const changeSchema = z.object({ currentPassword: z.string().min(1), newPassword: passwordRule });

// a fake hash so login takes the same time whether or not the email exists
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);

// what we are allowed to send back about a user (never the password hash)
function publicUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    emailVerified: user.emailVerified,
    preferences: user.preferences,
  };
}

// ---------- PUBLIC ROUTES ----------

// 1) register: always creates the lowest role ("reader")
authRouter.post("/register", authEmailLimiter, async (req, res) => {
  const { name, email, password } = registerSchema.parse(req.body);
  const existing = await UserModel.findOne({ email });

  // same answer for new and existing emails, so nobody can discover who is registered
  const genericReply = {
    success: true,
    message: "If this email can be registered, a verification email has been sent",
  };

  if (existing) {
    if (!existing.emailVerified) {
      const token = await createAuthToken(existing._id, "verify_email", 60 * 24);
      await sendMail({
        to: email,
        subject: "Verify your email",
        text: `Open this link to verify: ${env.clientUrls[0]}/verify-email?token=${token}`,
      });
    }
    return res.status(201).json(genericReply);
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await UserModel.create({ name, email, passwordHash, role: "reader" });
  const token = await createAuthToken(user._id, "verify_email", 60 * 24);
  await sendMail({
    to: email,
    subject: "Verify your email",
    text: `Open this link to verify: ${env.clientUrls[0]}/verify-email?token=${token}`,
  });
  res.status(201).json(genericReply);
});

// 2) verify email
authRouter.post("/verify-email", async (req, res) => {
  const { token } = tokenSchema.parse(req.body);
  const userId = await consumeAuthToken(token, "verify_email");
  if (!userId) throw new AppError(400, "Invalid or expired token");
  await UserModel.updateOne({ _id: userId }, { emailVerified: true });
  res.status(200).json({ success: true, message: "Email verified. You can login now" });
});

// 3) login
authRouter.post("/login", loginLimiter, async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  const user = await UserModel.findOne({ email }).select("+passwordHash");
  const ok = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);
  if (!user || !ok) throw new AppError(401, "Invalid email or password");
  if (!user.emailVerified) throw new AppError(403, "Please verify your email first");
  if (user.status !== "active") throw new AppError(403, "Account is suspended");

  // rotate the session: throw away the old cookie's session, make a brand new one
  const oldSid = req.cookies?.[env.cookieName];
  if (oldSid) await destroySession(oldSid);
  const { sid, csrfToken } = await createSession(user._id, req.get("user-agent"));
  setSessionCookie(res, sid);

  res.status(200).json({ success: true, user: publicUser(user), csrfToken });
});

// 4) forgot password (same reply whether the email exists or not)
authRouter.post("/forgot-password", authEmailLimiter, async (req, res) => {
  const { email } = forgotSchema.parse(req.body);
  const user = await UserModel.findOne({ email });
  if (user && user.status === "active") {
    const token = await createAuthToken(user._id, "reset_password", 30);
    await sendMail({
      to: email,
      subject: "Reset your password",
      text: `Open this link to reset: ${env.clientUrls[0]}/reset-password?token=${token}`,
    });
  }
  res.status(200).json({ success: true, message: "If the email exists, a reset link was sent" });
});

// 5) reset password: token works once, then every session of the user is revoked
authRouter.post("/reset-password", async (req, res) => {
  const { token, newPassword } = resetSchema.parse(req.body);
  const userId = await consumeAuthToken(token, "reset_password");
  if (!userId) throw new AppError(400, "Invalid or expired token");
  const passwordHash = await bcrypt.hash(newPassword, 10);
  await UserModel.updateOne({ _id: userId }, { passwordHash });
  await destroyAllUserSessions(userId);
  res.status(200).json({ success: true, message: "Password changed. Please login again" });
});

// ---------- LOGGED-IN ROUTES ----------

// 6) who am I? (also gives the csrf token to the frontend)
authRouter.get("/me", requireAuth, (req, res) => {
  res.status(200).json({
    success: true,
    user: publicUser(req.user),
    csrfToken: req.session.csrfToken,
  });
});

// 7) logout
authRouter.post("/logout", requireAuth, async (req, res) => {
  await destroySession(req.cookies[env.cookieName]);
  clearSessionCookie(res);
  res.status(200).json({ success: true, message: "Logged out" });
});

// 8) change password: revoke every session, then start a fresh one
authRouter.post("/change-password", requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = changeSchema.parse(req.body);
  const user = await UserModel.findById(req.user._id).select("+passwordHash");
  const ok = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!ok) throw new AppError(400, "Current password is wrong");

  user.passwordHash = await bcrypt.hash(newPassword, 10);
  await user.save();
  await destroyAllUserSessions(user._id);
  const { sid, csrfToken } = await createSession(user._id, req.get("user-agent"));
  setSessionCookie(res, sid);
  res.status(200).json({ success: true, message: "Password changed", csrfToken });
});

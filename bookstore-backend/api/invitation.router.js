import express from "express";
import { z } from "zod";
import { env } from "../config.js";
import { InvitationModel } from "../models/invitation.model.js";
import { UserModel } from "../models/user.model.js";
import { AuditModel } from "../models/audit.model.js";
import { AppError } from "../middleware/error.middleware.js";
import { requireAuth, requireRole } from "../middleware/auth.middleware.js";
import { validateIds } from "../middleware/validate.middleware.js";
import { generateSecret, sha256 } from "../services/token.service.js";
import { sendMail } from "../services/mail.service.js";

export const invitationRouter = express.Router();
const INVITE_HOURS = 72;

// ADMIN: invite someone to become staff (the link expires after 72 hours)
invitationRouter.post("/", requireRole("admin"), async (req, res) => {
  const { email, role, reason } = z
    .object({
      email: z.string().trim().toLowerCase().email(),
      role: z.enum(["bookseller", "admin"]),
      reason: z.string().trim().min(5).max(200),
    })
    .parse(req.body);

  // an older pending invitation for the same email is replaced
  await InvitationModel.updateMany({ email, status: "pending" }, { status: "revoked" });
  const token = generateSecret();
  const invitation = await InvitationModel.create({
    email,
    role,
    reason,
    tokenHash: sha256(token),
    expiresAt: new Date(Date.now() + INVITE_HOURS * 60 * 60 * 1000),
    invitedBy: req.user._id,
  });
  await AuditModel.create({ actorId: req.user._id, action: "invitation.created", targetType: "invitation", targetId: invitation._id, reason, details: { email, role } });
  await sendMail({
    to: email,
    subject: "You are invited to join the bookstore staff",
    text: `Login with this email, then open: ${env.clientUrls[0]}/accept-invitation?token=${token}  (valid ${INVITE_HOURS} hours)`,
  });
  res.status(201).json({ success: true, invitation: { id: invitation._id, email, role, expiresAt: invitation.expiresAt } });
});

// ADMIN: list invitations
invitationRouter.get("/", requireRole("admin"), async (req, res) => {
  const invitations = await InvitationModel.find({}).select("-tokenHash").sort({ createdAt: -1 }).limit(100);
  res.status(200).json({ success: true, invitations });
});

// ADMIN: cancel a pending invitation
invitationRouter.delete("/:id", requireRole("admin"), validateIds("id"), async (req, res) => {
  const inv = await InvitationModel.findOneAndUpdate({ _id: req.params.id, status: "pending" }, { status: "revoked" });
  if (!inv) throw new AppError(404, "Pending invitation not found");
  await AuditModel.create({ actorId: req.user._id, action: "invitation.revoked", targetType: "invitation", targetId: inv._id, reason: "revoked by admin" });
  res.status(200).json({ success: true, message: "Invitation revoked" });
});

// THE INVITED PERSON: accept while logged in with the SAME (verified) email
invitationRouter.post("/accept", requireAuth, async (req, res) => {
  const { token } = z.object({ token: z.string().min(10) }).parse(req.body);
  // atomic: only the first use works; must be pending, not expired, and for THIS email
  const inv = await InvitationModel.findOneAndUpdate(
    { tokenHash: sha256(token), status: "pending", expiresAt: { $gt: new Date() }, email: req.user.email },
    { status: "accepted", acceptedBy: req.user._id, acceptedAt: new Date() }
  );
  if (!inv) throw new AppError(400, "Invitation is invalid, expired, already used or not for this account");

  const user = await UserModel.findById(req.user._id);
  const before = user.role;
  user.role = inv.role;
  await user.save();
  await AuditModel.create({
    actorId: user._id,
    action: "user.role_change",
    targetType: "user",
    targetId: user._id,
    reason: `accepted invitation: ${inv.reason}`,
    details: { from: before, to: inv.role, invitedBy: inv.invitedBy },
  });
  res.status(200).json({ success: true, role: user.role });
});

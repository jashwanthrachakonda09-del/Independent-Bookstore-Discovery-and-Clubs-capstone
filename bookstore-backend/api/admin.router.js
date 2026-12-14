import express from "express";
import { z } from "zod";
import { UserModel } from "../models/user.model.js";
import { AuditModel } from "../models/audit.model.js";
import { AppError } from "../middleware/error.middleware.js";
import { requireRole } from "../middleware/auth.middleware.js";
import { validateIds } from "../middleware/validate.middleware.js";

export const adminRouter = express.Router();
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// find users (to pick someone for a staff role)
adminRouter.get("/users", requireRole("admin"), async (req, res) => {
  const { q } = z.object({ q: z.string().trim().max(60).optional() }).parse(req.query);
  const filter = q ? { $or: [{ name: new RegExp(escapeRegex(q), "i") }, { email: new RegExp(escapeRegex(q), "i") }] } : {};
  const users = await UserModel.find(filter).select("name email role status emailVerified").limit(50);
  res.status(200).json({ success: true, users });
});

// grant or remove a STAFF role. Signup can never do this.
adminRouter.patch("/users/:id/staff-role", requireRole("admin"), validateIds("id"), async (req, res) => {
  const { role, reason } = z
    .object({ role: z.enum(["reader", "bookseller", "admin"]), reason: z.string().trim().min(5).max(200) })
    .parse(req.body);
  if (String(req.user._id) === req.params.id) throw new AppError(400, "You cannot change your own role");

  const target = await UserModel.findById(req.params.id);
  if (!target) throw new AppError(404, "User not found");
  if (!target.emailVerified) throw new AppError(400, "User has not verified their email");

  // never leave the shop without an administrator
  if (target.role === "admin" && role !== "admin") {
    const admins = await UserModel.countDocuments({ role: "admin", status: "active" });
    if (admins <= 1) throw new AppError(409, "At least one administrator is required");
  }
  const before = target.role;
  target.role = role;
  await target.save();
  await AuditModel.create({
    actorId: req.user._id,
    action: "user.role_change",
    targetType: "user",
    targetId: target._id,
    reason,
    details: { from: before, to: role },
  });
  res.status(200).json({ success: true, user: { id: target._id, name: target.name, role: target.role } });
});

adminRouter.get("/audit-events", requireRole("admin"), async (req, res) => {
  const events = await AuditModel.find({}).sort({ createdAt: -1 }).limit(100);
  res.status(200).json({ success: true, events });
});

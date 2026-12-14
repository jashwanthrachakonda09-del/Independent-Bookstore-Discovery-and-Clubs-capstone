import express from "express";
import { z } from "zod";
import { BookModel } from "../models/book.model.js";
import { ClubModel } from "../models/club.model.js";
import { ClubMembershipModel } from "../models/clubmembership.model.js";
import { MeetingModel } from "../models/meeting.model.js";
import { ReadingProgressModel } from "../models/readingprogress.model.js";
import { UserModel } from "../models/user.model.js";
import { AuditModel } from "../models/audit.model.js";
import { AppError } from "../middleware/error.middleware.js";
import { requireAuth, requireRole } from "../middleware/auth.middleware.js";
import { validateIds } from "../middleware/validate.middleware.js";
import { getMembership, requireClubMember, requireClubModerator } from "../services/club.service.js";

export const clubRouter = express.Router();
const idString = z.string().regex(/^[a-f0-9]{24}$/i, "invalid id");

function publicClub(club, currentBook, nextMeeting) {
  return {
    id: club._id,
    name: club.name,
    description: club.description,
    theme: club.theme,
    discussionRules: club.discussionRules,
    currentBook: currentBook ? { id: currentBook._id, title: currentBook.title, author: currentBook.author } : null,
    nextMeeting: nextMeeting ? { date: nextMeeting.meetingDate, location: nextMeeting.location } : null,
  };
}

// ================= PUBLIC =================

// published clubs and their next meeting date (no member names)
clubRouter.get("/", async (req, res) => {
  const clubs = await ClubModel.find({ status: "published" }).sort({ name: 1 });
  const result = [];
  for (const club of clubs) {
    const [book, meeting] = await Promise.all([
      club.currentBookId ? BookModel.findById(club.currentBookId).select("title author") : null,
      MeetingModel.findOne({ clubId: club._id, meetingDate: { $gt: new Date() } }).sort({ meetingDate: 1 }),
    ]);
    result.push(publicClub(club, book, meeting));
  }
  res.status(200).json({ success: true, clubs: result });
});

// the clubs I belong to (and my role in each). Must be BEFORE "/:id".
clubRouter.get("/mine", requireAuth, async (req, res) => {
  const memberships = await ClubMembershipModel.find({ userId: req.user._id, status: "active" }).populate("clubId", "name currentBookId");
  res.status(200).json({
    success: true,
    clubs: memberships
      .filter((m) => m.clubId)
      .map((m) => ({ id: m.clubId._id, name: m.clubId.name, role: m.role, currentBookId: m.clubId.currentBookId })),
  });
});

clubRouter.get("/:id", validateIds("id"), async (req, res) => {
  const club = await ClubModel.findOne({ _id: req.params.id, status: "published" });
  if (!club) throw new AppError(404, "Club not found");
  const book = club.currentBookId ? await BookModel.findById(club.currentBookId).select("title author") : null;
  const meetings = await MeetingModel.find({ clubId: club._id, meetingDate: { $gt: new Date() } }).sort({ meetingDate: 1 }).limit(5);
  res.status(200).json({
    success: true,
    club: publicClub(club, book, meetings[0]),
    meetings: meetings.map((m) => ({ id: m._id, date: m.meetingDate, location: m.location, readThroughChapter: m.readThroughChapter })),
  });
});

// ================= READER =================

// join a club, optionally declaring how far you have read the club book
clubRouter.post("/:id/join", requireAuth, validateIds("id"), async (req, res) => {
  const data = z
    .object({
      declaredChapter: z.number().int().min(0).max(500).optional(),
      declaredPage: z.number().int().min(0).max(5000).optional(),
      progressVisibility: z.enum(["private", "club"]).default("private"),
    })
    .parse(req.body ?? {});

  const club = await ClubModel.findOne({ _id: req.params.id, status: "published" });
  if (!club) throw new AppError(404, "Club not found");

  const existing = await ClubMembershipModel.findOne({ clubId: club._id, userId: req.user._id });
  if (existing?.status === "removed") throw new AppError(403, "You were removed from this club");
  if (existing) throw new AppError(409, "You are already a member");

  const membership = await ClubMembershipModel.create({ clubId: club._id, userId: req.user._id, role: "member" });

  // remember the declared progress for the club book
  if (club.currentBookId && data.declaredChapter !== undefined) {
    await ReadingProgressModel.findOneAndUpdate(
      { userId: req.user._id, bookId: club.currentBookId },
      { chapter: data.declaredChapter, page: data.declaredPage, visibility: data.progressVisibility },
      { upsert: true, setDefaultsOnInsert: true }
    );
  }
  res.status(201).json({ success: true, membership });
});

clubRouter.post("/:id/leave", requireAuth, validateIds("id"), async (req, res) => {
  const result = await ClubMembershipModel.updateOne(
    { clubId: req.params.id, userId: req.user._id, status: "active", role: "member" },
    { status: "removed", removedAt: new Date(), removedBy: req.user._id }
  );
  if (!result.modifiedCount) throw new AppError(404, "Membership not found (moderators cannot leave)");
  res.status(200).json({ success: true, message: "You left the club" });
});

// members list: moderators and members can see it.
// Reading progress is shown ONLY for people who chose "club" visibility.
clubRouter.get("/:id/members", requireAuth, validateIds("id"), async (req, res) => {
  await requireClubMember(req.user._id, req.params.id);
  const club = await ClubModel.findById(req.params.id);
  const memberships = await ClubMembershipModel.find({ clubId: club._id, status: "active" }).populate("userId", "name");
  const progressByUser = new Map();
  if (club.currentBookId) {
    const list = await ReadingProgressModel.find({ bookId: club.currentBookId, visibility: "club" });
    list.forEach((p) => progressByUser.set(String(p.userId), p));
  }
  const members = memberships.map((m) => {
    const p = progressByUser.get(String(m.userId._id));
    return { userId: m.userId._id, name: m.userId.name, role: m.role, progress: p ? { chapter: p.chapter, page: p.page } : null };
  });
  res.status(200).json({ success: true, members });
});

// ================= CLUB MODERATOR =================

// change club info / rules / limits / current book
clubRouter.patch("/:id", requireAuth, validateIds("id"), async (req, res) => {
  await requireClubModerator(req.user._id, req.params.id);
  const data = z
    .object({
      description: z.string().max(1000),
      theme: z.string().max(100),
      discussionRules: z.string().max(2000),
      maxPagesPerDay: z.number().int().min(1).max(500),
      avoidContentTags: z.array(z.string().trim().toLowerCase().max(40)).max(15),
      currentBookId: idString,
    })
    .partial()
    .strict()
    .parse(req.body);
  if (data.currentBookId && !(await BookModel.exists({ _id: data.currentBookId, catalogStatus: "active" }))) {
    throw new AppError(404, "Book not found");
  }
  const club = await ClubModel.findByIdAndUpdate(req.params.id, data, { returnDocument: "after" });
  res.status(200).json({ success: true, club });
});

// schedule a meeting
clubRouter.post("/:id/meetings", requireAuth, validateIds("id"), async (req, res) => {
  await requireClubModerator(req.user._id, req.params.id);
  const data = z
    .object({
      bookId: idString.optional(),
      meetingDate: z.coerce.date().refine((d) => d > new Date(), "Meeting must be in the future"),
      location: z.string().trim().max(100).optional(),
      readThroughChapter: z.number().int().min(0).max(500).optional(),
      notes: z.string().max(1000).optional(),
    })
    .parse(req.body);
  const meeting = await MeetingModel.create({ ...data, clubId: req.params.id, createdBy: req.user._id });
  res.status(201).json({ success: true, meeting });
});

// remove a member (membership revocation, audited)
clubRouter.delete("/:id/members/:userId", requireAuth, validateIds("id", "userId"), async (req, res) => {
  const { reason } = z.object({ reason: z.string().trim().min(5).max(200) }).parse(req.body);
  if (req.user.role !== "admin") await requireClubModerator(req.user._id, req.params.id);
  const target = await getMembership(req.params.userId, req.params.id);
  if (!target) throw new AppError(404, "Member not found");
  if (target.role === "moderator") throw new AppError(400, "Remove the moderator role first (admin)");
  target.status = "removed";
  target.removedAt = new Date();
  target.removedBy = req.user._id;
  await target.save();
  await AuditModel.create({ actorId: req.user._id, action: "club.member_removed", targetType: "club", targetId: target.clubId, reason, details: { userId: req.params.userId } });
  res.status(200).json({ success: true, message: "Member removed" });
});

// ================= BOOKSELLER / ADMIN =================

// create a club (optionally with its first moderator)
clubRouter.post("/", requireRole("bookseller", "admin"), async (req, res) => {
  const data = z
    .object({
      name: z.string().trim().min(2).max(80),
      description: z.string().max(1000).optional(),
      theme: z.string().max(100).optional(),
      discussionRules: z.string().max(2000).optional(),
      maxPagesPerDay: z.number().int().min(1).max(500).optional(),
      avoidContentTags: z.array(z.string().trim().toLowerCase().max(40)).max(15).optional(),
      moderatorUserId: idString.optional(),
    })
    .parse(req.body);
  const { moderatorUserId, ...clubFields } = data;
  const club = await ClubModel.create({ ...clubFields, createdBy: req.user._id });
  if (moderatorUserId) {
    if (!(await UserModel.exists({ _id: moderatorUserId }))) throw new AppError(404, "Moderator user not found");
    await ClubMembershipModel.create({ clubId: club._id, userId: moderatorUserId, role: "moderator" });
    await AuditModel.create({ actorId: req.user._id, action: "club.moderator_added", targetType: "club", targetId: club._id, details: { userId: moderatorUserId } });
  }
  res.status(201).json({ success: true, club });
});

// ================= ADMIN =================

// grant / revoke the moderator role of ONE club
clubRouter.post("/:id/moderators", requireRole("admin"), validateIds("id"), async (req, res) => {
  const { userId, action, reason } = z
    .object({ userId: idString, action: z.enum(["add", "remove"]), reason: z.string().trim().min(5).max(200) })
    .parse(req.body);
  if (!(await ClubModel.exists({ _id: req.params.id }))) throw new AppError(404, "Club not found");
  if (!(await UserModel.exists({ _id: userId }))) throw new AppError(404, "User not found");
  await ClubMembershipModel.findOneAndUpdate(
    { clubId: req.params.id, userId },
    action === "add"
      ? { role: "moderator", status: "active", $unset: { removedAt: 1, removedBy: 1 } }
      : { role: "member" },
    { upsert: action === "add", setDefaultsOnInsert: true }
  );
  await AuditModel.create({ actorId: req.user._id, action: `club.moderator_${action}`, targetType: "club", targetId: req.params.id, reason, details: { userId } });
  res.status(200).json({ success: true, message: `Moderator ${action} done` });
});

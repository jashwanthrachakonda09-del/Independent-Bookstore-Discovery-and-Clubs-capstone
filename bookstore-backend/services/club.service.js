import { ClubMembershipModel } from "../models/clubmembership.model.js";
import { ReadingProgressModel } from "../models/readingprogress.model.js";
import { AppError } from "../middleware/error.middleware.js";

// the active membership of a user in a club (or null)
export function getMembership(userId, clubId) {
  return ClubMembershipModel.findOne({ userId, clubId, status: "active" });
}

// must be an active member (any role) of this club
export async function requireClubMember(userId, clubId) {
  const m = await getMembership(userId, clubId);
  if (!m) throw new AppError(403, "You are not a member of this club");
  return m;
}

// must be a moderator OF THIS CLUB (being a moderator elsewhere gives nothing)
export async function requireClubModerator(userId, clubId) {
  const m = await getMembership(userId, clubId);
  if (!m || m.role !== "moderator") throw new AppError(403, "Only the club moderator can do this");
  return m;
}

// SPOILER BOUNDARY: the last chapter the assistant may talk about for this reader.
// A chapter the reader declares in the request wins, otherwise we use saved progress.
// null = unknown -> the assistant may only use the spoiler-free catalog description.
export async function getSpoilerBoundary(userId, bookId, declaredChapter) {
  if (Number.isInteger(declaredChapter)) return { chapter: declaredChapter, source: "declared" };
  const progress = await ReadingProgressModel.findOne({ userId, bookId });
  if (progress) return { chapter: progress.chapter, source: "saved_progress" };
  return { chapter: null, source: "unknown" };
}

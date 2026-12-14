import { AgentRunModel } from "../models/agentrun.model.js";
import { BookModel } from "../models/book.model.js";
import { ClubModel } from "../models/club.model.js";
import { AppError } from "../middleware/error.middleware.js";
import { availabilityOf } from "./book-search.service.js";
import { requireClubModerator } from "./club.service.js";
import { reserveBook } from "./reservation.service.js";

// The agent only PROPOSES. This function is the separate confirmation step:
// a person presses "confirm" and we check EVERYTHING AGAIN with current data.
export async function confirmAgentAction({ user, runId, action, bookId, condition }) {
  // 1. the run must belong to this user
  const run = await AgentRunModel.findOne({ _id: runId, userId: user._id });
  if (!run) throw new AppError(404, "Agent run not found");
  if (run.status === "failed") throw new AppError(409, "This run failed and cannot be confirmed");

  // 2. the book must be one of the proposed SUITABLE books (the model cannot add new ones)
  const allowed = run.proposal?.actions?.some((a) => a.action === action && a.bookId === String(bookId));
  if (!allowed) throw new AppError(400, "This action was not part of the proposal");

  // 3. recheck current state
  const book = await BookModel.findById(bookId);
  if (!book || book.catalogStatus !== "active") throw new AppError(409, "This book can no longer be used");

  if (action === "select_club_book") {
    if (!run.clubId) throw new AppError(400, "This run has no club");
    await requireClubModerator(user._id, run.clubId); // permission checked NOW, not when the agent ran
    // only once per run: the update below succeeds for the first click only
    const marked = await AgentRunModel.findOneAndUpdate(
      { _id: run._id, "confirmed.action": { $ne: "select_club_book" } },
      { $push: { confirmed: { action, bookId: book._id, by: user._id } } }
    );
    if (!marked) throw new AppError(409, "A club book was already selected from this run");
    await ClubModel.updateOne({ _id: run.clubId }, { currentBookId: book._id });
    return { success: true, message: `"${book.title}" is now the club book` };
  }

  if (action === "reserve") {
    if (!["new", "used"].includes(condition)) throw new AppError(400, "condition must be new or used");
    if (availabilityOf(book).totalReservable < 1) throw new AppError(409, "No copies available any more");
    // reserveBook does its own atomic stock check, so a race is still safe
    const reservation = await reserveBook({ userId: user._id, bookId: book._id, condition, source: "agent" });
    await AgentRunModel.updateOne(
      { _id: run._id },
      { $push: { confirmed: { action, bookId: book._id, by: user._id } } }
    );
    return { success: true, message: `"${book.title}" reserved`, reservation };
  }

  throw new AppError(400, "Unknown action");
}

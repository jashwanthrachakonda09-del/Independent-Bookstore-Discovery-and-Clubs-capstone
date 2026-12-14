import { BookModel } from "../models/book.model.js";
import { ReservationModel } from "../models/reservation.model.js";
import { PickupWindowModel } from "../models/pickupwindow.model.js";
import { AppError } from "../middleware/error.middleware.js";

export const HOLD_HOURS = 48;
const MAX_WINDOW_DAYS = 14; // a pickup window can be at most 14 days ahead

// new copies and used copies are counted in different fields
function stockFields(condition) {
  return condition === "new"
    ? { available: "availableNew", held: "heldNew" }
    : { available: "availableUsed", held: "heldUsed" };
}

// put a copy back on the shelf (cancelled or expired hold)
async function returnCopy(bookId, condition) {
  const f = stockFields(condition);
  await BookModel.updateOne({ _id: bookId }, { $inc: { [f.available]: 1, [f.held]: -1 } });
}

// free the pickup slot again (never below zero)
async function releaseWindow(windowId) {
  if (!windowId) return;
  await PickupWindowModel.updateOne({ _id: windowId, booked: { $gt: 0 } }, { $inc: { booked: -1 } });
}

// RESERVE ONE COPY.
// Stock check + stock change happen in ONE atomic MongoDB update, so two readers
// clicking at the same moment can never reserve the last copy twice.
// The optional pickup slot is taken the same atomic way.
export async function reserveBook({ userId, bookId, condition, source = "manual", pickupWindowId }) {
  await expireStaleHolds();
  const f = stockFields(condition);
  const now = new Date();

  // 1) take a pickup slot (only if the reader chose one)
  let pickupWindow = null;
  if (pickupWindowId) {
    pickupWindow = await PickupWindowModel.findOneAndUpdate(
      {
        _id: pickupWindowId,
        startsAt: { $gt: now, $lt: new Date(now.getTime() + MAX_WINDOW_DAYS * 86400000) },
        $expr: { $lt: ["$booked", "$capacity"] }, // still has room
      },
      { $inc: { booked: 1 } },
      { returnDocument: "after" }
    );
    if (!pickupWindow) throw new AppError(409, "That pickup window is full or not available");
  }

  try {
    // 2) take one copy
    const book = await BookModel.findOneAndUpdate(
      { _id: bookId, catalogStatus: "active", [f.available]: { $gte: 1 } },
      { $inc: { [f.available]: -1, [f.held]: 1 } },
      { returnDocument: "after" }
    );

    if (!book) {
      // find out WHY, to give a clear message
      const existing = await BookModel.findById(bookId);
      if (!existing || existing.catalogStatus === "draft") throw new AppError(404, "Book not found");
      if (existing.catalogStatus === "unavailable") {
        throw new AppError(409, "This title is unavailable and cannot be reserved");
      }
      throw new AppError(409, `No ${condition} copies are available right now`);
    }

    // 3) save the reservation
    const defaultExpiry = now.getTime() + HOLD_HOURS * 60 * 60 * 1000;
    const holdExpiresAt = new Date(Math.max(defaultExpiry, pickupWindow ? pickupWindow.endsAt.getTime() : 0));
    try {
      return await ReservationModel.create({
        userId,
        bookId,
        condition,
        source,
        holdExpiresAt,
        pickupWindowId: pickupWindow?._id,
      });
    } catch (err) {
      await returnCopy(bookId, condition); // reservation could not be saved -> give the copy back
      if (err.code === 11000) throw new AppError(409, "You already have an active hold for this book");
      throw err;
    }
  } catch (err) {
    await releaseWindow(pickupWindow?._id); // anything failed -> free the pickup slot too
    throw err;
  }
}

// owner cancels their own hold
export async function cancelReservation({ reservationId, userId }) {
  const reservation = await ReservationModel.findOneAndUpdate(
    { _id: reservationId, userId, status: "held" },
    { status: "cancelled" },
    { returnDocument: "after" }
  );
  if (!reservation) throw new AppError(404, "Active reservation not found");
  await returnCopy(reservation.bookId, reservation.condition);
  await releaseWindow(reservation.pickupWindowId);
  return reservation;
}

// bookseller confirms the reader collected the book
export async function collectReservation({ reservationId, staffId }) {
  await expireStaleHolds();
  const reservation = await ReservationModel.findOneAndUpdate(
    { _id: reservationId, status: "held" },
    { status: "collected", collectedAt: new Date(), collectedBy: staffId },
    { returnDocument: "after" }
  );
  if (!reservation) throw new AppError(409, "Reservation is not an active hold");
  const f = stockFields(reservation.condition);
  // the copy leaves the shop: it is no longer "held"
  await BookModel.updateOne({ _id: reservation.bookId }, { $inc: { [f.held]: -1 } });
  return reservation;
}

// abandoned holds (past their expiry) go back on the shelf
export async function expireStaleHolds() {
  let count = 0;
  while (count < 500) {
    const reservation = await ReservationModel.findOneAndUpdate(
      { status: "held", holdExpiresAt: { $lt: new Date() } },
      { status: "expired" }
    );
    if (!reservation) break;
    await returnCopy(reservation.bookId, reservation.condition);
    await releaseWindow(reservation.pickupWindowId);
    count++;
  }
  return count;
}

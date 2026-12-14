import express from "express";
import { z } from "zod";
import { ReservationModel } from "../models/reservation.model.js";
import { requireAuth, requireRole } from "../middleware/auth.middleware.js";
import { validateIds } from "../middleware/validate.middleware.js";
import { cancelReservation, collectReservation, expireStaleHolds } from "../services/reservation.service.js";

export const reservationRouter = express.Router();

// my reservations
reservationRouter.get("/mine", requireAuth, async (req, res) => {
  await expireStaleHolds();
  const reservations = await ReservationModel.find({ userId: req.user._id })
    .populate("bookId", "title author")
    .populate("pickupWindowId", "startsAt endsAt note")
    .sort({ createdAt: -1 });
  res.status(200).json({ success: true, reservations });
});

// bookseller: see holds waiting for collection
reservationRouter.get("/staff", requireRole("bookseller"), async (req, res) => {
  const { status } = z.object({ status: z.enum(["held", "collected", "cancelled", "expired"]).default("held") }).parse(req.query);
  await expireStaleHolds();
  const reservations = await ReservationModel.find({ status })
    .populate("bookId", "title author")
    .populate("userId", "name email")
    .populate("pickupWindowId", "startsAt endsAt note")
    .sort({ holdExpiresAt: 1 })
    .limit(100);
  res.status(200).json({ success: true, reservations });
});

// the reader cancels their own hold
reservationRouter.post("/:id/cancellation", requireAuth, validateIds("id"), async (req, res) => {
  const reservation = await cancelReservation({ reservationId: req.params.id, userId: req.user._id });
  res.status(200).json({ success: true, reservation });
});

// bookseller confirms collection
reservationRouter.post("/:id/collection", requireRole("bookseller"), validateIds("id"), async (req, res) => {
  const reservation = await collectReservation({ reservationId: req.params.id, staffId: req.user._id });
  res.status(200).json({ success: true, reservation });
});

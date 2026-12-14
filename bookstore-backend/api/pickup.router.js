import express from "express";
import { z } from "zod";
import { PickupWindowModel } from "../models/pickupwindow.model.js";
import { AppError } from "../middleware/error.middleware.js";
import { requireRole } from "../middleware/auth.middleware.js";
import { validateIds } from "../middleware/validate.middleware.js";

export const pickupRouter = express.Router();

function view(w) {
  return { id: w._id, startsAt: w.startsAt, endsAt: w.endsAt, capacity: w.capacity, remaining: w.capacity - w.booked, note: w.note };
}

// PUBLIC: upcoming pickup windows and how many places are left
pickupRouter.get("/", async (req, res) => {
  const windows = await PickupWindowModel.find({ startsAt: { $gt: new Date() } }).sort({ startsAt: 1 }).limit(50);
  res.status(200).json({ success: true, windows: windows.map(view) });
});

// BOOKSELLER: create a window
pickupRouter.post("/", requireRole("bookseller"), async (req, res) => {
  const data = z
    .object({
      startsAt: z.coerce.date(),
      endsAt: z.coerce.date(),
      capacity: z.number().int().min(1).max(100),
      note: z.string().max(200).optional(),
    })
    .refine((d) => d.startsAt > new Date(), "startsAt must be in the future")
    .refine((d) => d.endsAt > d.startsAt, "endsAt must be after startsAt")
    .parse(req.body);
  const window = await PickupWindowModel.create({ ...data, createdBy: req.user._id });
  res.status(201).json({ success: true, window: view(window) });
});

// BOOKSELLER: change capacity / note (capacity can never go below the places already booked)
pickupRouter.patch("/:id", requireRole("bookseller"), validateIds("id"), async (req, res) => {
  const data = z
    .object({ capacity: z.number().int().min(1).max(100), note: z.string().max(200) })
    .partial()
    .strict()
    .parse(req.body);
  const filter = { _id: req.params.id };
  if (data.capacity !== undefined) filter.booked = { $lte: data.capacity };
  const window = await PickupWindowModel.findOneAndUpdate(filter, data, { returnDocument: "after" });
  if (!window) throw new AppError(409, "Window not found, or capacity is lower than the pickups already booked");
  res.status(200).json({ success: true, window: view(window) });
});

// BOOKSELLER: delete a window nobody booked
pickupRouter.delete("/:id", requireRole("bookseller"), validateIds("id"), async (req, res) => {
  const result = await PickupWindowModel.deleteOne({ _id: req.params.id, booked: 0 });
  if (!result.deletedCount) throw new AppError(409, "Window not found or it already has booked pickups");
  res.status(200).json({ success: true, message: "Window deleted" });
});

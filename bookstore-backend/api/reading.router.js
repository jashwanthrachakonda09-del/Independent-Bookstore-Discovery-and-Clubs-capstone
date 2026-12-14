import express from "express";
import { z } from "zod";
import { BookModel } from "../models/book.model.js";
import { ReadingListModel } from "../models/readinglist.model.js";
import { ReadingProgressModel } from "../models/readingprogress.model.js";
import { AppError } from "../middleware/error.middleware.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { validateIds } from "../middleware/validate.middleware.js";

export const readingListRouter = express.Router();
export const progressRouter = express.Router();

const idString = z.string().regex(/^[a-f0-9]{24}$/i, "invalid id");

// ---------- reading lists (private to the owner) ----------

// create a list, or replace the books of the list with the same name
readingListRouter.post("/", requireAuth, async (req, res) => {
  const { name, bookIds } = z
    .object({ name: z.string().trim().min(1).max(60), bookIds: z.array(idString).max(100) })
    .parse(req.body);
  const unique = [...new Set(bookIds)];
  const count = await BookModel.countDocuments({ _id: { $in: unique }, catalogStatus: { $in: ["active", "unavailable"] } });
  if (count !== unique.length) throw new AppError(400, "Some books do not exist");

  const list = await ReadingListModel.findOneAndUpdate(
    { userId: req.user._id, name },
    { bookIds: unique },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
  );
  res.status(201).json({ success: true, list });
});

readingListRouter.get("/", requireAuth, async (req, res) => {
  const lists = await ReadingListModel.find({ userId: req.user._id }).populate("bookIds", "title author pageCount");
  res.status(200).json({ success: true, lists });
});

// userId in the filter: you can only ever touch YOUR list
readingListRouter.delete("/:id", requireAuth, validateIds("id"), async (req, res) => {
  const result = await ReadingListModel.deleteOne({ _id: req.params.id, userId: req.user._id });
  if (!result.deletedCount) throw new AppError(404, "List not found");
  res.status(200).json({ success: true, message: "List deleted" });
});

// ---------- reading progress (the spoiler boundary) ----------

progressRouter.patch("/", requireAuth, async (req, res) => {
  const data = z
    .object({
      bookId: idString,
      chapter: z.number().int().min(0).max(500),
      page: z.number().int().min(0).max(5000).optional(),
      visibility: z.enum(["private", "club"]).optional(),
    })
    .parse(req.body);
  const book = await BookModel.exists({ _id: data.bookId });
  if (!book) throw new AppError(404, "Book not found");
  const { bookId, ...fields } = data;
  const progress = await ReadingProgressModel.findOneAndUpdate(
    { userId: req.user._id, bookId },
    fields,
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
  );
  res.status(200).json({ success: true, progress });
});

progressRouter.get("/", requireAuth, async (req, res) => {
  const progress = await ReadingProgressModel.find({ userId: req.user._id }).populate("bookId", "title author pageCount");
  res.status(200).json({ success: true, progress });
});

import express from "express";
import { z } from "zod";
import { BookModel } from "../models/book.model.js";
import { AuditModel } from "../models/audit.model.js";
import { AppError } from "../middleware/error.middleware.js";
import { requireAuth, requireRole } from "../middleware/auth.middleware.js";
import { validateIds } from "../middleware/validate.middleware.js";
import { aiLimiter } from "../middleware/rate-limit.middleware.js";
import { embedBook, publicBook, semanticSearchBooks } from "../services/book-search.service.js";
import { reserveBook } from "../services/reservation.service.js";

export const bookRouter = express.Router();

const tagList = z.array(z.string().trim().toLowerCase().min(1).max(40)).max(12);
// fields of a book WITHOUT defaults. Used for edits, so a PATCH never resets fields you did not send.
const bookFields = z.object({
  title: z.string().trim().min(1).max(150),
  author: z.string().trim().min(1).max(100),
  isbn: z.string().trim().max(20),
  genres: tagList,
  themes: tagList,
  contentTags: tagList,
  synopsis: z.string().trim().min(20).max(3000),
  pageCount: z.number().int().min(1).max(5000),
  year: z.number().int().min(1000).max(2100),
  priceNew: z.number().min(0),
  priceUsed: z.number().min(0),
  catalogStatus: z.enum(["draft", "active", "unavailable"]),
  availableNew: z.number().int().min(0),
  availableUsed: z.number().int().min(0),
});

// creating a book: some fields are required, others get defaults
const bookSchema = bookFields
  .pick({ title: true, author: true, synopsis: true, pageCount: true })
  .extend({
    isbn: bookFields.shape.isbn.optional(),
    genres: tagList.default([]),
    themes: tagList.default([]),
    contentTags: tagList.default([]),
    year: bookFields.shape.year.optional(),
    priceNew: bookFields.shape.priceNew.optional(),
    priceUsed: bookFields.shape.priceUsed.optional(),
    catalogStatus: bookFields.shape.catalogStatus.default("active"),
    availableNew: bookFields.shape.availableNew.default(0),
    availableUsed: bookFields.shape.availableUsed.default(0),
  });

// editing a book: every field optional and NO defaults
const bookUpdateSchema = bookFields.omit({ availableNew: true, availableUsed: true }).partial().strict();

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// ================= PUBLIC =================

// browse catalog (keyword filters)
bookRouter.get("/", async (req, res) => {
  const query = z
    .object({
      q: z.string().trim().max(100).optional(),
      genre: z.string().trim().toLowerCase().max(40).optional(),
      theme: z.string().trim().toLowerCase().max(40).optional(),
      maxPages: z.coerce.number().int().positive().optional(),
      reservableOnly: z.enum(["true", "false"]).optional(),
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(50).default(12),
    })
    .parse(req.query);

  const filter = { catalogStatus: { $in: ["active", "unavailable"] } };
  if (query.q) {
    const rx = new RegExp(escapeRegex(query.q), "i");
    filter.$or = [{ title: rx }, { author: rx }];
  }
  if (query.genre) filter.genres = query.genre;
  if (query.theme) filter.themes = query.theme;
  if (query.maxPages) filter.pageCount = { $lte: query.maxPages };
  if (query.reservableOnly === "true") {
    filter.catalogStatus = "active";
    filter.$and = [{ $or: [{ availableNew: { $gt: 0 } }, { availableUsed: { $gt: 0 } }] }];
  }

  const [total, books] = await Promise.all([
    BookModel.countDocuments(filter),
    BookModel.find(filter)
      .select("-embedding")
      .sort({ title: 1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .lean(),
  ]);
  res.status(200).json({ success: true, total, page: query.page, books: books.map(publicBook) });
});

// STAFF: full list with exact stock numbers (also draft books)
bookRouter.get("/staff/list", requireRole("bookseller", "admin"), async (req, res) => {
  const { q } = z.object({ q: z.string().trim().max(100).optional() }).parse(req.query);
  const filter = q ? { $or: [{ title: new RegExp(escapeRegex(q), "i") }, { author: new RegExp(escapeRegex(q), "i") }] } : {};
  const books = await BookModel.find(filter).select("-embedding").sort({ title: 1 }).limit(100);
  res.status(200).json({
    success: true,
    books: books.map((b) => ({
      id: b._id, title: b.title, author: b.author, pageCount: b.pageCount, genres: b.genres,
      catalogStatus: b.catalogStatus, priceNew: b.priceNew, priceUsed: b.priceUsed,
      availableNew: b.availableNew, availableUsed: b.availableUsed, heldNew: b.heldNew, heldUsed: b.heldUsed,
      hasEmbedding: !!b.embeddingModel,
    })),
  });
});

// genres and themes for the filter dropdowns
bookRouter.get("/themes", async (req, res) => {
  const filter = { catalogStatus: { $in: ["active", "unavailable"] } };
  const [genres, themes] = await Promise.all([
    BookModel.distinct("genres", filter),
    BookModel.distinct("themes", filter),
  ]);
  res.status(200).json({ success: true, genres: genres.sort(), themes: themes.sort() });
});

// SEMANTIC discovery: "something cosy with a small-town secret"
bookRouter.post("/search", aiLimiter, async (req, res) => {
  const body = z
    .object({
      query: z.string().trim().min(2).max(300),
      maxPages: z.number().int().positive().max(5000).optional(),
      genres: z.array(z.string().trim().max(40)).max(5).optional(),
      limit: z.number().int().min(1).max(20).optional(),
    })
    .parse(req.body);
  const books = await semanticSearchBooks(body);
  res.status(200).json({ success: true, books });
});

// one book
bookRouter.get("/:id", validateIds("id"), async (req, res) => {
  const book = await BookModel.findOne({
    _id: req.params.id,
    catalogStatus: { $in: ["active", "unavailable"] },
  }).select("-embedding");
  if (!book) throw new AppError(404, "Book not found");
  res.status(200).json({ success: true, book: publicBook(book) });
});

// ================= READER =================

// reserve ONE copy (atomic, see reservation.service.js)
bookRouter.post("/:id/reservations", requireAuth, validateIds("id"), async (req, res) => {
  const { condition, pickupWindowId } = z
    .object({ condition: z.enum(["new", "used"]), pickupWindowId: z.string().regex(/^[a-f0-9]{24}$/i).optional() })
    .parse(req.body);
  const reservation = await reserveBook({ userId: req.user._id, bookId: req.params.id, condition, pickupWindowId });
  res.status(201).json({ success: true, reservation });
});

// ================= BOOKSELLER =================

bookRouter.post("/", requireRole("bookseller"), async (req, res) => {
  const data = bookSchema.parse(req.body);
  const book = await BookModel.create({ ...data, createdBy: req.user._id });
  let embeddingStatus = "ready";
  try {
    await embedBook(book);
  } catch (err) {
    embeddingStatus = "pending"; // Ollama may be off; POST /api/books/reindex fixes it later
  }
  res.status(201).json({ success: true, book: publicBook(book), embeddingStatus });
});

// make embeddings for every book that has none (or an outdated one)
bookRouter.post("/reindex", requireRole("bookseller"), async (req, res) => {
  const books = await BookModel.find({});
  let updated = 0;
  for (const book of books) if (await embedBook(book)) updated++;
  res.status(200).json({ success: true, updated });
});

// edit a book. Bookseller: details. Admin: only the catalog status (dispute handling).
bookRouter.patch("/:id", requireRole("bookseller", "admin"), validateIds("id"), async (req, res) => {
  let data;
  if (req.user.role === "admin") {
    data = z.object({ catalogStatus: z.enum(["draft", "active", "unavailable"]), reason: z.string().min(5) }).strict().parse(req.body);
  } else {
    data = bookUpdateSchema.parse(req.body);
  }
  const { reason, ...changes } = data;
  const book = await BookModel.findByIdAndUpdate(req.params.id, changes, { returnDocument: "after" });
  if (!book) throw new AppError(404, "Book not found");
  if (req.user.role === "admin") {
    await AuditModel.create({ actorId: req.user._id, action: "book.status_change", targetType: "book", targetId: book._id, reason, details: changes });
  }
  let embeddingStatus = "ready";
  try {
    await embedBook(book);
  } catch {
    embeddingStatus = "pending";
  }
  res.status(200).json({ success: true, book: publicBook(book), embeddingStatus });
});

// change stock. Uses atomic updates so numbers can never go below zero.
bookRouter.patch("/:id/stock", requireRole("bookseller"), validateIds("id"), async (req, res) => {
  const { newDelta = 0, usedDelta = 0, reason } = z
    .object({
      newDelta: z.number().int().min(-1000).max(1000).optional(),
      usedDelta: z.number().int().min(-1000).max(1000).optional(),
      reason: z.string().trim().min(3).max(200),
    })
    .parse(req.body);

  const filter = { _id: req.params.id };
  const inc = {};
  if (newDelta) {
    inc.availableNew = newDelta;
    if (newDelta < 0) filter.availableNew = { $gte: -newDelta };
  }
  if (usedDelta) {
    inc.availableUsed = usedDelta;
    if (usedDelta < 0) filter.availableUsed = { $gte: -usedDelta };
  }
  if (!Object.keys(inc).length) throw new AppError(400, "Nothing to change");

  const book = await BookModel.findOneAndUpdate(filter, { $inc: inc }, { returnDocument: "after" });
  if (!book) throw new AppError(409, "Book not found or stock would go below zero");
  await AuditModel.create({ actorId: req.user._id, action: "stock.change", targetType: "book", targetId: book._id, reason, details: { newDelta, usedDelta } });
  res.status(200).json({
    success: true,
    stock: { availableNew: book.availableNew, availableUsed: book.availableUsed, heldNew: book.heldNew, heldUsed: book.heldUsed },
  });
});

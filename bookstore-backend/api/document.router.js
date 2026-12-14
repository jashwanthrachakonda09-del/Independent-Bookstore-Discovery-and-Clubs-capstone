import express from "express";
import { z } from "zod";
import { BookModel } from "../models/book.model.js";
import { ClubMembershipModel } from "../models/clubmembership.model.js";
import { env } from "../config.js";
import { ChunkModel } from "../models/chunk.model.js";
import { DocumentModel } from "../models/document.model.js";
import { AppError } from "../middleware/error.middleware.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { validateIds } from "../middleware/validate.middleware.js";
import { upload } from "../middleware/upload.middleware.js";
import { requireClubModerator } from "../services/club.service.js";
import {
  deleteDocument,
  embedDocument,
  processUploadedFile,
  setDocumentApproval,
} from "../services/document-ingest.service.js";

export const documentRouter = express.Router();
const idString = z.string().regex(/^[a-f0-9]{24}$/i, "invalid id");

// who may manage a document?
//  store_policy / excerpt  -> any bookseller
//  club_material           -> the moderator of THAT club
async function assertCanManage(user, doc) {
  if (doc.kind === "club_material") {
    await requireClubModerator(user._id, doc.clubId);
  } else if (user.role !== "bookseller") {
    throw new AppError(403, "Only booksellers can manage this document");
  }
}

async function loadManagedDocument(req) {
  const doc = await DocumentModel.findById(req.params.id);
  if (!doc) throw new AppError(404, "Document not found");
  await assertCanManage(req.user, doc);
  return doc;
}

// ---- upload (multipart/form-data: file, title, kind, bookId?, clubId?) ----
documentRouter.post("/", requireAuth, upload.single("file"), async (req, res) => {
  if (!req.file) throw new AppError(400, "File is required (field name: file)");
  const data = z
    .object({
      title: z.string().trim().min(2).max(120),
      kind: z.enum(["store_policy", "excerpt", "club_material"]),
      bookId: idString.optional(),
      clubId: idString.optional(),
    })
    .parse(req.body);

  // permission by kind
  if (data.kind === "club_material") {
    if (!data.clubId) throw new AppError(400, "clubId is required for club material");
    await requireClubModerator(req.user._id, data.clubId);
  } else if (req.user.role !== "bookseller") {
    throw new AppError(403, "Only booksellers can upload this kind of document");
  }
  if (data.kind === "excerpt" && !data.bookId) throw new AppError(400, "bookId is required for excerpts");
  if (data.bookId && !(await BookModel.exists({ _id: data.bookId }))) throw new AppError(404, "Book not found");

  const doc = await DocumentModel.create({
    ...data,
    uploadedBy: req.user._id,
    fileName: req.file.originalname,
    mimeType: req.file.mimetype,
    size: req.file.size,
    status: "uploaded",
  });

  // the heavy work runs in the background; the screen polls GET /api/documents/:id
  processUploadedFile(doc._id, { buffer: req.file.buffer, mimetype: req.file.mimetype }).catch((e) =>
    console.log("Ingest error:", e.message)
  );
  res.status(202).json({ success: true, document: doc });
});

// ---- re-embed documents whose chunks were made with an OLD embedding model ----
// Run this after you change EMBEDDING_MODEL (and recreate the vector index).
documentRouter.post("/reembed", requireAuth, async (req, res) => {
  if (req.user.role !== "bookseller") throw new AppError(403, "Only booksellers can do this");
  const staleIds = await ChunkModel.distinct("documentId", { embeddingModel: { $ne: env.embeddingModel } });
  for (const id of staleIds) await embedDocument(id);
  res.status(200).json({ success: true, documentsReembedded: staleIds.length, model: env.embeddingModel });
});

// ---- list what I can manage (the upload status screen) ----
documentRouter.get("/", requireAuth, async (req, res) => {
  const or = [];
  if (req.user.role === "bookseller") or.push({ kind: { $in: ["store_policy", "excerpt"] } });
  const moderated = await ClubMembershipModel.find({ userId: req.user._id, role: "moderator", status: "active" });
  if (moderated.length) or.push({ kind: "club_material", clubId: { $in: moderated.map((m) => m.clubId) } });
  if (!or.length) throw new AppError(403, "You have no documents to manage");
  const documents = await DocumentModel.find({ $or: or }).sort({ createdAt: -1 }).limit(100);
  res.status(200).json({ success: true, documents });
});

documentRouter.get("/:id", requireAuth, validateIds("id"), async (req, res) => {
  const doc = await loadManagedDocument(req);
  res.status(200).json({ success: true, document: doc });
});

// ---- retry a failed embedding (no duplicate chunks, see embedDocument) ----
documentRouter.post("/:id/retry", requireAuth, validateIds("id"), async (req, res) => {
  const doc = await loadManagedDocument(req);
  if (doc.status !== "failed") throw new AppError(409, "Only failed documents can be retried");
  if (doc.failedStage !== "embedding") throw new AppError(409, "Extraction failed. Please upload the file again");
  embedDocument(doc._id).catch((e) => console.log("Retry error:", e.message));
  res.status(202).json({ success: true, message: "Retry started" });
});

// ---- approve / revoke: revoking hides the text from the assistant immediately ----
documentRouter.patch("/:id/approval", requireAuth, validateIds("id"), async (req, res) => {
  const doc = await loadManagedDocument(req);
  const { approved } = z.object({ approved: z.boolean() }).parse(req.body);
  await setDocumentApproval(doc._id, approved);
  res.status(200).json({ success: true, approved });
});

// ---- delete: the chunks are deleted too ----
documentRouter.delete("/:id", requireAuth, validateIds("id"), async (req, res) => {
  const doc = await loadManagedDocument(req);
  await deleteDocument(doc._id);
  res.status(200).json({ success: true, message: "Document and its chunks deleted" });
});

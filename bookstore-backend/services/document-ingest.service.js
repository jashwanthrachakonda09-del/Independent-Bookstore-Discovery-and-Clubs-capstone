import { env } from "../config.js";
import { DocumentModel, DocumentTextModel } from "../models/document.model.js";
import { ChunkModel } from "../models/chunk.model.js";
import { splitIntoChunks } from "./chunk.service.js";
import { generateEmbeddings } from "./get-embedding.service.js";

// ---------- step 1: get the text out of the file ----------
export async function extractPages({ buffer, mimetype }) {
  if (mimetype === "application/pdf") {
    // real PDFs start with the bytes "%PDF"
    if (buffer.subarray(0, 4).toString() !== "%PDF") throw new Error("File is not a valid PDF");
    // pdfjs reads the PDF page by page, so we keep real page numbers
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const pdf = await pdfjs.getDocument({ data: new Uint8Array(buffer), useSystemFonts: true, verbosity: 0 }).promise;
    const pages = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const content = await (await pdf.getPage(n)).getTextContent();
      // hasEOL marks the end of a text line
      const text = content.items.map((item) => item.str + (item.hasEOL ? "\n" : " ")).join("");
      pages.push({ page: n, text });
    }
    const total = pages.reduce((n, p) => n + p.text.trim().length, 0);
    if (total < 20) throw new Error("No readable text found (scanned PDFs are not supported yet)");
    return pages;
  }
  const text = buffer.toString("utf8");
  if (text.trim().length < 20) throw new Error("The text file is empty");
  return [{ page: null, text }];
}

async function markFailed(documentId, stage, err) {
  await DocumentModel.updateOne(
    { _id: documentId },
    { status: "failed", failedStage: stage, error: String(err.message || err).slice(0, 300) }
  );
}

// ---------- step 2: chunks + embeddings ----------
// Safe to run again and again: old chunks of this version are removed first,
// and a unique index forbids duplicates.
export async function embedDocument(documentId) {
  const doc = await DocumentModel.findById(documentId);
  if (!doc) return;
  try {
    const stored = await DocumentTextModel.findOne({ documentId, documentVersion: doc.version });
    if (!stored) throw new Error("Extracted text not found. Please upload the file again");

    await DocumentModel.updateOne({ _id: documentId }, { status: "embedding", error: null, failedStage: null });

    const chunks = splitIntoChunks(stored.pages.map((p) => ({ page: p.page, text: p.text })));
    if (!chunks.length) throw new Error("No text chunks could be created");

    // embed in small batches so the local model is not overloaded
    const embeddings = [];
    for (let i = 0; i < chunks.length; i += 16) {
      const batch = chunks.slice(i, i + 16).map((c) => c.text);
      embeddings.push(...(await generateEmbeddings(batch, "document")));
    }

    await ChunkModel.deleteMany({ documentId, documentVersion: doc.version });
    await ChunkModel.insertMany(
      chunks.map((c, i) => ({
        documentId,
        documentVersion: doc.version,
        chunkIndex: c.chunkIndex,
        kind: doc.kind,
        bookId: doc.bookId,
        clubId: doc.clubId,
        chapter: c.chapter,
        pageStart: c.pageStart,
        pageEnd: c.pageEnd,
        section: c.section,
        text: c.text,
        embedding: embeddings[i],
        embeddingModel: env.embeddingModel,
        active: doc.approved,
      }))
    );
    await DocumentModel.updateOne({ _id: documentId }, { status: "ready", chunkCount: chunks.length });
  } catch (err) {
    await markFailed(documentId, "embedding", err);
  }
}

// ---------- the whole pipeline for an uploaded file ----------
export async function processUploadedFile(documentId, file) {
  try {
    await DocumentModel.updateOne({ _id: documentId }, { status: "extracting", error: null, failedStage: null });
    const doc = await DocumentModel.findById(documentId);
    const pages = await extractPages(file);
    await DocumentTextModel.findOneAndUpdate(
      { documentId, documentVersion: doc.version },
      { pages },
      { upsert: true }
    );
  } catch (err) {
    await markFailed(documentId, "extracting", err);
    return;
  }
  await embedDocument(documentId);
}

// ---------- used by the seed script (text instead of a file) ----------
export async function createAndIngestText({ fields, pages }) {
  const doc = await DocumentModel.create({ ...fields, status: "uploaded" });
  await DocumentTextModel.create({ documentId: doc._id, documentVersion: doc.version, pages });
  await embedDocument(doc._id);
  return DocumentModel.findById(doc._id);
}

// ---------- removing / changing access ----------
export async function deleteDocument(documentId) {
  await ChunkModel.deleteMany({ documentId });
  await DocumentTextModel.deleteMany({ documentId });
  await DocumentModel.deleteOne({ _id: documentId });
}

// revoking approval hides the chunks from search at once
export async function setDocumentApproval(documentId, approved) {
  await DocumentModel.updateOne({ _id: documentId }, { approved });
  await ChunkModel.updateMany({ documentId }, { active: approved });
}

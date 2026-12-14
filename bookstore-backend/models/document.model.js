import { Schema, model } from "mongoose";

// one uploaded source (store policy PDF, excerpt file, club material)
const documentSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    kind: { type: String, enum: ["store_policy", "excerpt", "club_material"], required: true },
    bookId: { type: Schema.Types.ObjectId, ref: "book" },
    clubId: { type: Schema.Types.ObjectId, ref: "club" },
    uploadedBy: { type: Schema.Types.ObjectId, ref: "user", required: true },
    fileName: String,
    mimeType: String,
    size: Number,
    version: { type: Number, default: 1 },
    // approved = staff confirmed the text may be used by the assistant
    approved: { type: Boolean, default: true },
    // the pipeline states the UI shows
    status: {
      type: String,
      enum: ["uploaded", "extracting", "embedding", "ready", "failed"],
      default: "uploaded",
    },
    failedStage: { type: String, enum: ["extracting", "embedding", null], default: null },
    error: String,
    chunkCount: { type: Number, default: 0 },
  },
  { timestamps: true, versionKey: false, strict: "throw" }
);

export const DocumentModel = model("document", documentSchema);

// the extracted text is kept separately so "retry" can re-embed without the file
const documentTextSchema = new Schema(
  {
    documentId: { type: Schema.Types.ObjectId, ref: "document", required: true },
    documentVersion: { type: Number, required: true },
    pages: [{ _id: false, page: Number, text: String }],
  },
  { timestamps: true, versionKey: false, strict: "throw" }
);
documentTextSchema.index({ documentId: 1, documentVersion: 1 }, { unique: true });

export const DocumentTextModel = model("documenttext", documentTextSchema);

import { Schema, model } from "mongoose";

// small pieces of a document + their embedding. This is what vector search reads.
const chunkSchema = new Schema(
  {
    documentId: { type: Schema.Types.ObjectId, ref: "document", required: true },
    documentVersion: { type: Number, required: true },
    chunkIndex: { type: Number, required: true },
    kind: { type: String, enum: ["store_policy", "excerpt", "club_material"], required: true },
    // scope metadata is stored WITH the embedding so we can filter before searching
    bookId: { type: Schema.Types.ObjectId, ref: "book" },
    clubId: { type: Schema.Types.ObjectId, ref: "club" },
    chapter: { type: Number, default: 0 }, // 0 = not tied to a chapter
    pageStart: Number,
    pageEnd: Number,
    section: String,
    text: { type: String, required: true },
    embedding: { type: [Number], required: true },
    embeddingModel: { type: String, required: true },
    // active=false when the document is deleted or its approval is revoked
    active: { type: Boolean, default: true },
  },
  { timestamps: true, versionKey: false, strict: "throw" }
);

// same document version + same chunk number can exist only once (safe retries)
chunkSchema.index({ documentId: 1, documentVersion: 1, chunkIndex: 1 }, { unique: true });

export const ChunkModel = model("chunk", chunkSchema);

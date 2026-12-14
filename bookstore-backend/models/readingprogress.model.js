import { Schema, model } from "mongoose";

// how far a reader has read a book. This is the "spoiler boundary" for the assistant.
const progressSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "user", required: true },
    bookId: { type: Schema.Types.ObjectId, ref: "book", required: true },
    chapter: { type: Number, required: true, min: 0 },
    page: { type: Number, min: 0 },
    // private = only me, club = other members of my clubs can see it
    visibility: { type: String, enum: ["private", "club"], default: "private" },
  },
  { timestamps: true, versionKey: false, strict: "throw" }
);
progressSchema.index({ userId: 1, bookId: 1 }, { unique: true });

export const ReadingProgressModel = model("readingprogress", progressSchema);

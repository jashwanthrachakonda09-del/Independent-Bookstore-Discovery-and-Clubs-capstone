import { Schema, model } from "mongoose";

// private reading lists: only the owner can read them
const readingListSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "user", required: true, index: true },
    name: { type: String, required: true, trim: true },
    bookIds: [{ type: Schema.Types.ObjectId, ref: "book" }],
  },
  { timestamps: true, versionKey: false, strict: "throw" }
);
readingListSchema.index({ userId: 1, name: 1 }, { unique: true });

export const ReadingListModel = model("readinglist", readingListSchema);

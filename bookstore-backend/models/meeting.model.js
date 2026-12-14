import { Schema, model } from "mongoose";

const meetingSchema = new Schema(
  {
    clubId: { type: Schema.Types.ObjectId, ref: "club", required: true, index: true },
    bookId: { type: Schema.Types.ObjectId, ref: "book" },
    meetingDate: { type: Date, required: true },
    location: { type: String, default: "In store" },
    // members agree to discuss only up to this chapter
    readThroughChapter: { type: Number, min: 0 },
    notes: { type: String, default: "" },
    createdBy: { type: Schema.Types.ObjectId, ref: "user" },
  },
  { timestamps: true, versionKey: false, strict: "throw" }
);

export const MeetingModel = model("meeting", meetingSchema);

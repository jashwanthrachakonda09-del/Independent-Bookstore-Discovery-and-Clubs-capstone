import { Schema, model } from "mongoose";

const clubSchema = new Schema(
  {
    name: { type: String, required: [true, "Club name is required"], trim: true },
    description: { type: String, default: "" },
    theme: { type: String, default: "" },
    status: { type: String, enum: ["draft", "published"], default: "published" },
    currentBookId: { type: Schema.Types.ObjectId, ref: "book" },
    discussionRules: { type: String, default: "" },
    // club limits used by the agent tool compareClubConstraints
    maxPagesPerDay: { type: Number, default: 40, min: 1 },
    avoidContentTags: { type: [String], default: [] },
    createdBy: { type: Schema.Types.ObjectId, ref: "user" },
  },
  { timestamps: true, versionKey: false, strict: "throw" }
);

export const ClubModel = model("club", clubSchema);

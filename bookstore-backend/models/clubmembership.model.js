import { Schema, model } from "mongoose";

// membership is stored separately from the user account.
// "moderator" is a role INSIDE one club only.
const membershipSchema = new Schema(
  {
    clubId: { type: Schema.Types.ObjectId, ref: "club", required: true },
    userId: { type: Schema.Types.ObjectId, ref: "user", required: true },
    role: { type: String, enum: ["member", "moderator"], default: "member" },
    status: { type: String, enum: ["active", "removed"], default: "active" },
    joinedAt: { type: Date, default: Date.now },
    removedAt: Date,
    removedBy: { type: Schema.Types.ObjectId, ref: "user" },
  },
  { timestamps: true, versionKey: false, strict: "throw" }
);
membershipSchema.index({ clubId: 1, userId: 1 }, { unique: true });

export const ClubMembershipModel = model("clubmembership", membershipSchema);

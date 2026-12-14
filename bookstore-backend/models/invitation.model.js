import { Schema, model } from "mongoose";

// an admin invites someone (by email) to become staff. The link expires.
const invitationSchema = new Schema(
  {
    email: { type: String, required: true, lowercase: true, trim: true },
    role: { type: String, enum: ["bookseller", "admin"], required: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    status: { type: String, enum: ["pending", "accepted", "revoked"], default: "pending" },
    reason: { type: String, required: true },
    invitedBy: { type: Schema.Types.ObjectId, ref: "user", required: true },
    acceptedBy: { type: Schema.Types.ObjectId, ref: "user" },
    acceptedAt: Date,
  },
  { timestamps: true, versionKey: false, strict: "throw" }
);
invitationSchema.index({ email: 1, status: 1 });

export const InvitationModel = model("invitation", invitationSchema);

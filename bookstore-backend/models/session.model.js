import { Schema, model } from "mongoose";

// one document = one logged-in browser. The cookie holds a random id,
// we store only its SHA-256 hash, so a database leak cannot be used to log in.
const sessionSchema = new Schema(
  {
    sessionHash: { type: String, required: true, unique: true },
    csrfToken: { type: String, required: true },
    userId: { type: Schema.Types.ObjectId, ref: "user", required: true, index: true },
    expiresAt: { type: Date, required: true },
    userAgent: String,
  },
  { timestamps: true, versionKey: false, strict: "throw" }
);

// MongoDB deletes the document automatically when expiresAt is reached
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const SessionModel = model("session", sessionSchema);

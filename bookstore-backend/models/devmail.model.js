import { Schema, model } from "mongoose";

// "development email inbox": instead of sending real emails we store them here
// so the verification / reset demo is repeatable. Disabled in production.
const devMailSchema = new Schema(
  {
    to: { type: String, required: true },
    subject: String,
    text: String,
    createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 },
  },
  { versionKey: false, strict: "throw" }
);

export const DevMailModel = model("devmail", devMailSchema);

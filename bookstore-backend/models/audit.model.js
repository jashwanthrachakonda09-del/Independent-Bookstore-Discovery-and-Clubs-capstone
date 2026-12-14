import { Schema, model } from "mongoose";

// who did what (role changes, stock changes, removals ...)
const auditSchema = new Schema(
  {
    actorId: { type: Schema.Types.ObjectId, ref: "user", required: true },
    action: { type: String, required: true },
    targetType: String,
    targetId: Schema.Types.ObjectId,
    reason: String,
    details: Schema.Types.Mixed,
  },
  { timestamps: true, versionKey: false, strict: "throw" }
);

export const AuditModel = model("audit", auditSchema);

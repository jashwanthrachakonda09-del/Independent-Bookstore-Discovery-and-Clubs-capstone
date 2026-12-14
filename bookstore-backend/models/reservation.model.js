import { Schema, model } from "mongoose";

const reservationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "user", required: true, index: true },
    bookId: { type: Schema.Types.ObjectId, ref: "book", required: true },
    condition: { type: String, enum: ["new", "used"], required: true },
    status: {
      type: String,
      enum: ["held", "collected", "cancelled", "expired"],
      default: "held",
    },
    holdExpiresAt: { type: Date, required: true },
    pickupWindowId: { type: Schema.Types.ObjectId, ref: "pickupwindow" },
    collectedAt: Date,
    collectedBy: { type: Schema.Types.ObjectId, ref: "user" },
    source: { type: String, enum: ["manual", "agent"], default: "manual" },
  },
  { timestamps: true, versionKey: false, strict: "throw" }
);

// a reader can have only ONE active hold per book (stops duplicates / double clicks)
reservationSchema.index(
  { userId: 1, bookId: 1 },
  { unique: true, partialFilterExpression: { status: "held" } }
);
reservationSchema.index({ status: 1, holdExpiresAt: 1 });

export const ReservationModel = model("reservation", reservationSchema);

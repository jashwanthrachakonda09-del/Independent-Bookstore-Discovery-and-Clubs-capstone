import { Schema, model } from "mongoose";

// a time slot when readers may collect reserved books (the bookseller manages these)
const pickupWindowSchema = new Schema(
  {
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    capacity: { type: Number, required: true, min: 1 }, // how many pickups fit in this slot
    booked: { type: Number, default: 0, min: 0 },
    note: { type: String, default: "" },
    createdBy: { type: Schema.Types.ObjectId, ref: "user" },
  },
  { timestamps: true, versionKey: false, strict: "throw" }
);
pickupWindowSchema.index({ startsAt: 1 });

export const PickupWindowModel = model("pickupwindow", pickupWindowSchema);

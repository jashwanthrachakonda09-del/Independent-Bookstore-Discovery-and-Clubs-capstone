import { Schema, model } from "mongoose";

const userSchema = new Schema(
  {
    name: { type: String, required: [true, "Name is required"], trim: true },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
    },
    // select:false means queries do NOT return the hash unless we ask for it
    passwordHash: { type: String, required: true, select: false },
    // signup always creates a "reader"; staff roles are granted only by an admin
    role: { type: String, enum: ["reader", "bookseller", "admin"], default: "reader" },
    emailVerified: { type: Boolean, default: false },
    status: { type: String, enum: ["active", "suspended"], default: "active" },
    preferences: {
      favoriteGenres: { type: [String], default: [] },
      favoriteThemes: { type: [String], default: [] },
    },
  },
  { timestamps: true, versionKey: false, strict: "throw" }
);

export const UserModel = model("user", userSchema);

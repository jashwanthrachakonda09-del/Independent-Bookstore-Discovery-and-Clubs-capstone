import { Schema, model } from "mongoose";

const messageSchema = new Schema(
  {
    role: { type: String, enum: ["user", "assistant"], required: true },
    content: { type: String, required: true },
    sources: { type: [Schema.Types.Mixed], default: undefined },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false, strict: "throw" }
);

// a chat is tied to ONE user and one scope (a book, a club or the store in general)
const conversationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "user", required: true, index: true },
    bookId: { type: Schema.Types.ObjectId, ref: "book" },
    clubId: { type: Schema.Types.ObjectId, ref: "club" },
    title: String,
    messages: { type: [messageSchema], default: [] },
  },
  { timestamps: true, versionKey: false, strict: "throw" }
);

export const ConversationModel = model("conversation", conversationSchema);

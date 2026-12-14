import { Schema, model } from "mongoose";

const toolRunSchema = new Schema(
  {
    tool: String,
    input: Schema.Types.Mixed,
    status: { type: String, enum: ["ok", "error"] },
    durationMs: Number,
    error: String,
  },
  { _id: false, strict: "throw" }
);

const confirmationSchema = new Schema(
  {
    action: { type: String, enum: ["select_club_book", "reserve"] },
    bookId: Schema.Types.ObjectId,
    by: Schema.Types.ObjectId,
    at: { type: Date, default: Date.now },
  },
  { _id: false, strict: "throw" }
);

// every agent request is saved: what was asked, which tools ran, what was proposed
const agentRunSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "user", required: true, index: true },
    clubId: { type: Schema.Types.ObjectId, ref: "club" },
    request: { type: String, required: true },
    status: { type: String, enum: ["completed", "incomplete", "failed"], required: true },
    answer: String,
    proposal: Schema.Types.Mixed,
    toolRuns: { type: [toolRunSchema], default: [] },
    confirmed: { type: [confirmationSchema], default: [] },
    durationMs: Number,
    model: String,
    error: String,
  },
  { timestamps: true, versionKey: false, strict: "throw" }
);

export const AgentRunModel = model("agentrun", agentRunSchema);

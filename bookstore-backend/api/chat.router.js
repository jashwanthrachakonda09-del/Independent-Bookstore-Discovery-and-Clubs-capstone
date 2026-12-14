import express from "express";
import { z } from "zod";
import { ConversationModel } from "../models/conversation.model.js";
import { AppError } from "../middleware/error.middleware.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { validateIds } from "../middleware/validate.middleware.js";
import { aiLimiter } from "../middleware/rate-limit.middleware.js";
import { answerQuestion } from "../services/rag.service.js";

export const chatRouter = express.Router();
const idString = z.string().regex(/^[a-f0-9]{24}$/i, "invalid id");

// ask a question (store policies, or a book within your spoiler limit, or club material)
chatRouter.post("/book-chat", requireAuth, aiLimiter, async (req, res) => {
  const data = z
    .object({
      message: z.string().trim().min(2).max(1000),
      conversationId: idString.optional(),
      bookId: idString.optional(),
      clubId: idString.optional(),
      declaredChapter: z.number().int().min(0).max(500).optional(),
    })
    .parse(req.body);

  const result = await answerQuestion({ user: req.user, question: data.message, ...data });
  res.status(200).json({ success: true, ...result });
});

// my conversations (only mine)
chatRouter.get("/conversations", requireAuth, async (req, res) => {
  const conversations = await ConversationModel.find({ userId: req.user._id })
    .select("title bookId clubId updatedAt")
    .sort({ updatedAt: -1 })
    .limit(50);
  res.status(200).json({ success: true, conversations });
});

chatRouter.get("/conversations/:id", requireAuth, validateIds("id"), async (req, res) => {
  const conversation = await ConversationModel.findOne({ _id: req.params.id, userId: req.user._id });
  if (!conversation) throw new AppError(404, "Conversation not found");
  res.status(200).json({ success: true, conversation });
});

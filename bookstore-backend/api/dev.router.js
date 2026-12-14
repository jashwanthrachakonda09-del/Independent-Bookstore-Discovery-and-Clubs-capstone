import express from "express";
import { z } from "zod";
import { DevMailModel } from "../models/devmail.model.js";

// development-only inbox: lets you read the verification / reset emails
export const devRouter = express.Router();

devRouter.get("/mails", async (req, res) => {
  const { to } = z.object({ to: z.string().trim().toLowerCase().email() }).parse(req.query);
  const mails = await DevMailModel.find({ to }).sort({ createdAt: -1 }).limit(10);
  res.status(200).json({ success: true, mails });
});

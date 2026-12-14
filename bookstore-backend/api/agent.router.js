import express from "express";
import { z } from "zod";
import { AgentRunModel } from "../models/agentrun.model.js";
import { AppError } from "../middleware/error.middleware.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { validateIds } from "../middleware/validate.middleware.js";
import { aiLimiter } from "../middleware/rate-limit.middleware.js";
import { getMembership } from "../services/club.service.js";
import { runReadingAgent } from "../services/agent.service.js";
import { confirmAgentAction } from "../services/agent-confirm.service.js";

export const agentRouter = express.Router();
const idString = z.string().regex(/^[a-f0-9]{24}$/i, "invalid id");

// run the agent. It returns a PROPOSAL; nothing is changed yet.
agentRouter.post("/reading-agent", requireAuth, aiLimiter, async (req, res) => {
  const data = z
    .object({
      message: z.string().trim().min(5).max(500),
      clubId: idString.optional(),
      groupSize: z.number().int().min(1).max(50).optional(),
    })
    .parse(req.body);

  let isModerator = false;
  if (data.clubId) {
    const membership = await getMembership(req.user._id, data.clubId);
    if (!membership) throw new AppError(403, "You are not a member of this club");
    isModerator = membership.role === "moderator";
  }
  const result = await runReadingAgent({ user: req.user, ...data, isModerator });
  res.status(200).json({ success: true, ...result });
});

// separate confirmation step (a person decides, then we re-check everything)
agentRouter.post("/agent-runs/:id/confirm", requireAuth, validateIds("id"), async (req, res) => {
  const data = z
    .object({
      action: z.enum(["select_club_book", "reserve"]),
      bookId: idString,
      condition: z.enum(["new", "used"]).optional(),
    })
    .parse(req.body);
  const result = await confirmAgentAction({ user: req.user, runId: req.params.id, ...data });
  res.status(200).json(result);
});

// look at one of my runs (tool names, inputs, status, duration)
agentRouter.get("/agent-runs/:id", requireAuth, validateIds("id"), async (req, res) => {
  const run = await AgentRunModel.findOne({ _id: req.params.id, userId: req.user._id });
  if (!run) throw new AppError(404, "Agent run not found");
  res.status(200).json({ success: true, run });
});

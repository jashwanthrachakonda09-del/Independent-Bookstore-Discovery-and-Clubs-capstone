import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { env } from "./config.js";
import { loadSession } from "./middleware/auth.middleware.js";
import { csrfProtection } from "./middleware/csrf.middleware.js";
import { errorHandler, notFound } from "./middleware/error.middleware.js";
import { authRouter } from "./api/auth.router.js";
import { bookRouter } from "./api/book.router.js";
import { reservationRouter } from "./api/reservation.router.js";
import { readingListRouter, progressRouter } from "./api/reading.router.js";
import { clubRouter } from "./api/club.router.js";
import { documentRouter } from "./api/document.router.js";
import { chatRouter } from "./api/chat.router.js";
import { agentRouter } from "./api/agent.router.js";
import { adminRouter } from "./api/admin.router.js";
import { invitationRouter } from "./api/invitation.router.js";
import { pickupRouter } from "./api/pickup.router.js";
import { devRouter } from "./api/dev.router.js";

export const app = express();

// CORS: only the frontend addresses from .env may call this API (with cookies)
app.use(
  cors({
    origin(origin, cb) {
      if (!origin || env.clientUrls.includes(origin)) return cb(null, true);
      cb(null, false);
    },
    credentials: true,
  })
);
//body parser middleware
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());
app.use(loadSession); // attaches req.user when the cookie is valid
app.use(csrfProtection); // blocks forged POST/PATCH/DELETE

app.get("/api/health", (req, res) => res.status(200).json({ success: true, status: "ok" }));

app.use("/api/auth", authRouter);
app.use("/api/books", bookRouter);
app.use("/api/reservations", reservationRouter);
app.use("/api/pickup-windows", pickupRouter);
app.use("/api/invitations", invitationRouter);
app.use("/api/reading-lists", readingListRouter);
app.use("/api/reading-progress", progressRouter);
app.use("/api/clubs", clubRouter);
app.use("/api/documents", documentRouter);
app.use("/api", chatRouter); // /api/book-chat, /api/conversations
app.use("/api", agentRouter); // /api/reading-agent, /api/agent-runs
app.use("/api", adminRouter); // /api/users, /api/audit-events
if (!env.isProduction) app.use("/api/dev", devRouter);

//unknown routes + error handling middleware
app.use(notFound);
app.use(errorHandler);

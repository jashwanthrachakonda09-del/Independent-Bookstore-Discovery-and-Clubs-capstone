import rateLimit from "express-rate-limit";
import { env } from "../config.js";

function limiter(windowMinutes, max, message) {
  return rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit: max,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => env.rateLimitDisabled,
    message: { success: false, message },
  });
}

// login: stops password guessing
export const loginLimiter = limiter(15, 10, "Too many login attempts, try again later");
// register / forgot password: stops email spam
export const authEmailLimiter = limiter(15, 10, "Too many requests, try again later");
// AI endpoints are slow and expensive on a local machine
export const aiLimiter = limiter(1, 20, "Too many AI requests, slow down");

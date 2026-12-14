import { ZodError } from "zod";
import { env } from "../config.js";

// our own error type: throw new AppError(404, "Book not found")
export class AppError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// 404 for unknown routes
export function notFound(req, res) {
  res.status(404).json({ success: false, message: "Route not found" });
}

// one place that turns every error into a clean JSON answer
export function errorHandler(err, req, res, next) {
  // our own errors
  if (err instanceof AppError) {
    return res.status(err.status).json({ success: false, message: err.message });
  }
  // zod validation errors (bad request body)
  if (err instanceof ZodError) {
    const errors = err.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`);
    return res.status(400).json({ success: false, message: "Validation failed", errors });
  }
  // mongoose validation / cast errors
  if (err.name === "ValidationError" || err.name === "CastError") {
    return res.status(400).json({ success: false, message: err.message });
  }
  // duplicate key (unique index)
  if (err.code === 11000) {
    return res.status(409).json({ success: false, message: "Duplicate record" });
  }
  // bad JSON body
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ success: false, message: "Invalid JSON" });
  }
  // file upload problems (multer)
  if (err.name === "MulterError") {
    return res.status(400).json({ success: false, message: err.message });
  }
  console.log("Error :", err);
  res.status(500).json({
    success: false,
    message: "Error occurred",
    reason: env.isProduction ? undefined : err.message,
  });
}

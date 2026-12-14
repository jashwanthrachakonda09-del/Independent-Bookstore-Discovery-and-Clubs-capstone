import { isValidObjectId } from "mongoose";
import { AppError } from "./error.middleware.js";

// use: router.get("/:id", validateIds("id"), handler)
// stops bad ids (like "abc") before they reach the database
export function validateIds(...names) {
  return (req, res, next) => {
    for (const name of names) {
      if (!isValidObjectId(req.params[name]) || String(req.params[name]).length !== 24) {
        throw new AppError(400, `Invalid ${name}`);
      }
    }
    next();
  };
}

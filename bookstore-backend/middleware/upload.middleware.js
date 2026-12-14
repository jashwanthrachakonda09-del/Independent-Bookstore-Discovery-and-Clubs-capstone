import multer from "multer";
import { AppError } from "./error.middleware.js";

const ALLOWED = {
  "application/pdf": ".pdf",
  "text/plain": ".txt",
};

// keep the file in memory (max 5 MB); we only need its text
export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter(req, file, cb) {
    const ext = file.originalname.toLowerCase().slice(file.originalname.lastIndexOf("."));
    if (ALLOWED[file.mimetype] !== ext) {
      return cb(new AppError(400, "Only text-based .pdf and .txt files are allowed"));
    }
    cb(null, true);
  },
});

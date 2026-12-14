import { Schema, model } from "mongoose";

const bookSchema = new Schema(
  {
    title: { type: String, required: [true, "Title is required"], trim: true },
    author: { type: String, required: [true, "Author is required"], trim: true },
    isbn: { type: String, trim: true },
    genres: { type: [String], default: [] },
    // themes = moods / topics people remember ("small town secrets", "found family")
    themes: { type: [String], default: [] },
    // content notes used by clubs to avoid things ("violence", "war" ...)
    contentTags: { type: [String], default: [] },
    synopsis: { type: String, required: [true, "Synopsis is required"] },
    pageCount: { type: Number, required: true, min: 1 },
    year: Number,
    priceNew: { type: Number, min: 0 },
    priceUsed: { type: Number, min: 0 },

    // draft = hidden, active = normal, unavailable = in catalog but cannot be reserved (out of print)
    catalogStatus: { type: String, enum: ["draft", "active", "unavailable"], default: "active" },

    // stock: "available" can be reserved, "held" is reserved by readers but not yet collected
    availableNew: { type: Number, default: 0, min: 0 },
    availableUsed: { type: Number, default: 0, min: 0 },
    heldNew: { type: Number, default: 0, min: 0 },
    heldUsed: { type: Number, default: 0, min: 0 },

    // semantic search data
    embedding: { type: [Number], default: undefined },
    embeddingModel: String,
    embeddingHash: String, // hash of the text we embedded, to know when to re-embed

    createdBy: { type: Schema.Types.ObjectId, ref: "user" },
  },
  { timestamps: true, versionKey: false, strict: "throw" }
);

bookSchema.index({ title: 1 });
bookSchema.index({ genres: 1 });

export const BookModel = model("book", bookSchema);

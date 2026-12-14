import { createHash } from "node:crypto";
import { env } from "../config.js";
import { BookModel } from "../models/book.model.js";
import { generateEmbedding } from "./get-embedding.service.js";
import { vectorSearch } from "./vector.service.js";

// ----- text we embed for a book -----
export function bookEmbeddingText(book) {
  return [
    `${book.title} by ${book.author}.`,
    book.genres?.length ? `Genres: ${book.genres.join(", ")}.` : "",
    book.themes?.length ? `Themes: ${book.themes.join(", ")}.` : "",
    book.synopsis,
  ]
    .filter(Boolean)
    .join(" ");
}

// create (or refresh) the embedding of a book. Skips work if nothing changed.
export async function embedBook(book) {
  const text = bookEmbeddingText(book);
  const hash = createHash("sha256").update(text + env.embeddingModel).digest("hex");
  if (book.embedding?.length && book.embeddingHash === hash) return false;
  const embedding = await generateEmbedding(text, "document");
  await BookModel.updateOne(
    { _id: book._id },
    { embedding, embeddingModel: env.embeddingModel, embeddingHash: hash }
  );
  return true;
}

// ----- availability: computed from stock numbers, never guessed by the AI -----
export function availabilityOf(book) {
  const reservable = book.availableNew + book.availableUsed;
  let status = "in_stock";
  if (book.catalogStatus === "unavailable") status = "unavailable";
  else if (reservable === 0) status = "out_of_stock";
  else if (reservable <= 2) status = "low_stock";
  return {
    status,
    newAvailable: book.catalogStatus !== "unavailable" && book.availableNew > 0,
    usedAvailable: book.catalogStatus !== "unavailable" && book.availableUsed > 0,
    totalReservable: book.catalogStatus === "unavailable" ? 0 : reservable,
  };
}

// what the public / readers may see about a book (no embedding, no exact held counts)
export function publicBook(book) {
  const b = book.toObject ? book.toObject() : book;
  const availability = availabilityOf(b);
  return {
    id: b._id,
    title: b.title,
    author: b.author,
    isbn: b.isbn,
    genres: b.genres,
    themes: b.themes,
    contentTags: b.contentTags,
    synopsis: b.synopsis,
    pageCount: b.pageCount,
    year: b.year,
    priceNew: b.priceNew,
    priceUsed: b.priceUsed,
    catalogStatus: b.catalogStatus,
    availability: {
      status: availability.status,
      newAvailable: availability.newAvailable,
      usedAvailable: availability.usedAvailable,
    },
  };
}

// which genres/themes of the book are literally mentioned in the question (explains a match)
function matchedAttributes(book, query) {
  const q = query.toLowerCase();
  const found = [];
  for (const attr of [...book.genres, ...book.themes]) {
    const words = attr.toLowerCase().split(/\s+/);
    if (words.some((w) => w.length > 3 && q.includes(w))) found.push(attr);
  }
  return found;
}

// ----- SEMANTIC SEARCH -----
// Meaning decides the ranking; hard limits (pages, genre) are applied exactly.
export async function semanticSearchBooks({ query, maxPages, genres, limit = 8 }) {
  const queryVector = await generateEmbedding(query, "query");

  const conditions = [{ catalogStatus: { $in: ["active", "unavailable"] } }];
  if (maxPages) conditions.push({ pageCount: { $lte: maxPages } });

  let results = await vectorSearch(BookModel, {
    index: "books_vector_index",
    queryVector,
    filter: { $and: conditions },
    limit: genres?.length ? 40 : limit,
    numCandidates: 100,
  });

  // exact genre filter in code
  if (genres?.length) {
    const wanted = genres.map((g) => g.toLowerCase());
    results = results.filter((b) => b.genres.some((g) => wanted.includes(g.toLowerCase())));
  }

  return results.slice(0, limit).map((b) => ({
    ...publicBook(b),
    matchedAttributes: matchedAttributes(b, query),
    matchStrength: b.score >= 0.82 ? "strong" : b.score >= 0.75 ? "good" : "weak",
    score: Number(b.score.toFixed(3)),
  }));
}

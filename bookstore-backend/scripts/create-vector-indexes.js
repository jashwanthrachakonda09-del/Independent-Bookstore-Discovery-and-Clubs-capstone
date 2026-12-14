// Run once after seeding:  npm run create-indexes
// Creates the two Atlas Vector Search indexes (same as clicking "Create vector search index" in Atlas).
import { connect, disconnect } from "mongoose";
import { env } from "../config.js";
import { BookModel } from "../models/book.model.js";
import { ChunkModel } from "../models/chunk.model.js";

const vectorField = {
  type: "vector",
  path: "embedding",
  numDimensions: env.embeddingDimensions, // must equal the embedding model output size
  similarity: "cosine",
};

const indexes = [
  {
    Model: BookModel,
    name: "books_vector_index",
    // fields we use to PRE-FILTER before the vector search
    fields: [vectorField, { type: "filter", path: "catalogStatus" }, { type: "filter", path: "pageCount" }],
  },
  {
    Model: ChunkModel,
    name: "chunks_vector_index",
    fields: [
      vectorField,
      { type: "filter", path: "active" },
      { type: "filter", path: "kind" },
      { type: "filter", path: "bookId" },
      { type: "filter", path: "clubId" },
      { type: "filter", path: "chapter" },
    ],
  },
];

await connect(env.dbUrl);
for (const { Model, name, fields } of indexes) {
  await Model.createCollection().catch(() => {}); // collection must exist first
  const existing = await Model.listSearchIndexes(name);
  if (existing.length) {
    console.log(`${name}: already exists (delete it in Atlas first if you changed dimensions)`);
    continue;
  }
  await Model.createSearchIndex({ name, type: "vectorSearch", definition: { fields } });
  console.log(`${name}: creation started (takes ~1 minute to become READY in Atlas)`);
}
await disconnect();

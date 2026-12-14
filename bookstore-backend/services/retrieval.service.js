import { env } from "../config.js";
import { ChunkModel } from "../models/chunk.model.js";
import { generateEmbedding } from "./get-embedding.service.js";
import { vectorSearch } from "./vector.service.js";

// Find the chunks closest in meaning to a question.
// `conditions` are the ACCESS rules (book, club, chapter limit ...) - they are applied
// before the search, so forbidden text can never come back.
export async function retrieveChunks({ query, conditions, limit = 4, minScore = env.minRagScore }) {
  const queryVector = await generateEmbedding(query, "query");
  const results = await vectorSearch(ChunkModel, {
    index: "chunks_vector_index",
    queryVector,
    filter: { $and: [{ active: true }, ...conditions] },
    limit,
    numCandidates: 100,
  });
  return results.filter((r) => r.score >= minScore);
}

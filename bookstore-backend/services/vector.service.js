import { env } from "../config.js";

function cosineScore(a, b) {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const cos = dot / (Math.sqrt(na) * Math.sqrt(nb) || 1);
  return (1 + cos) / 2; // Atlas reports cosine scores between 0 and 1 like this
}

// One function for vector search, used by books AND chunks.
//  filter = a normal MongoDB filter using only $and/$eq/$in/$lte...
//  (those work both as an Atlas pre-filter and as a normal find filter)
export async function vectorSearch(Model, { index, queryVector, filter = {}, limit = 5, numCandidates = 100 }) {
  if (env.vectorBackend === "local") {
    const docs = await Model.find(filter).lean();
    return docs
      .filter((d) => d.embedding?.length === queryVector.length)
      .map((d) => ({ ...d, score: cosineScore(queryVector, d.embedding) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map(({ embedding, ...rest }) => rest);
  }

  // real Atlas Vector Search. The filter is applied BEFORE the search (pre-filter),
  // so a reader can never get a chunk they are not allowed to see.
  return Model.aggregate([
    {
      $vectorSearch: {
        index,
        path: "embedding",
        queryVector,
        numCandidates,
        limit,
        filter,
      },
    },
    { $set: { score: { $meta: "vectorSearchScore" } } },
    { $unset: "embedding" },
  ]);
}

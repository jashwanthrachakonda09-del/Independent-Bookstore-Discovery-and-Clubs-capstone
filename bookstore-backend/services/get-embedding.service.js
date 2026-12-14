import { OllamaEmbeddings } from "@langchain/ollama";
import { env } from "../config.js";

//configure embedding model
const embeddingModel = new OllamaEmbeddings({
  model: env.embeddingModel,
  baseUrl: env.ollamaBaseUrl,
});

// nomic-embed-text works better when we tell it what the text is for
function withPrefix(text, kind) {
  if (!env.embeddingModel.includes("nomic")) return text;
  return kind === "query" ? `search_query: ${text}` : `search_document: ${text}`;
}

// tiny offline embedding (word hashing). Only for automated tests, never for real use.
function fakeEmbedding(text) {
  const vec = new Array(env.embeddingDimensions).fill(0);
  for (const word of text.toLowerCase().match(/[a-z0-9]+/g) || []) {
    let h = 0;
    for (const ch of word) h = (h * 31 + ch.charCodeAt(0)) % env.embeddingDimensions;
    vec[h] += 1;
  }
  const norm = Math.sqrt(vec.reduce((s, x) => s + x * x, 0)) || 1;
  return vec.map((x) => x / norm);
}

// the vector index must have EXACTLY the same size as the model output
function checkSize(embedding) {
  if (embedding.length !== env.embeddingDimensions) {
    throw new Error(
      `Embedding size is ${embedding.length} but EMBEDDING_DIMENSIONS is ${env.embeddingDimensions}. ` +
        `Fix .env and recreate the vector indexes.`
    );
  }
  return embedding;
}

function withTimeout(promise, ms, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms} ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// embedding of ONE text (a search question)
export async function generateEmbedding(text, kind = "query") {
  if (env.embeddingProvider === "fake") return fakeEmbedding(text);
  const embedding = await withTimeout(
    embeddingModel.embedQuery(withPrefix(text, kind)),
    60000,
    "Embedding"
  );
  return checkSize(embedding);
}

// embeddings of MANY texts (document chunks)
export async function generateEmbeddings(texts, kind = "document") {
  if (env.embeddingProvider === "fake") return texts.map(fakeEmbedding);
  const embeddings = await withTimeout(
    embeddingModel.embedDocuments(texts.map((t) => withPrefix(t, kind))),
    120000,
    "Embedding"
  );
  return embeddings.map(checkSize);
}

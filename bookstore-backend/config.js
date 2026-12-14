import { config } from "dotenv";
// load the .env file into process.env
config();

// one place to read every setting, so the rest of the code never touches process.env directly
export const env = {
  port: process.env.PORT || 4000,
  nodeEnv: process.env.NODE_ENV || "development",
  isProduction: process.env.NODE_ENV === "production",
  dbUrl: process.env.DB_URL,
  clientUrls: (process.env.CLIENT_URL || "http://localhost:5173")
    .split(",")
    .map((u) => u.trim()),

  ollamaBaseUrl: process.env.OLLAMA_BASE_URL || "http://localhost:11434",
  embeddingModel: process.env.EMBEDDING_MODEL || "nomic-embed-text:latest",
  embeddingDimensions: Number(process.env.EMBEDDING_DIMENSIONS || 768),
  chatModel: process.env.CHAT_MODEL || "qwen3:8b",
  llmTimeoutMs: Number(process.env.LLM_TIMEOUT_MS || 120000),

  cookieName: process.env.COOKIE_NAME || "sid",
  sessionTtlHours: Number(process.env.SESSION_TTL_HOURS || 24),
  cookieSameSite: process.env.COOKIE_SAMESITE || "lax",
  rateLimitDisabled: process.env.RATE_LIMIT_DISABLED === "true",

  minRagScore: Number(process.env.MIN_RAG_SCORE || 0.75),
};

// "atlas" = real $vectorSearch (default). "local" = plain JavaScript cosine search,
// ONLY for tests on a laptop MongoDB that has no vector search.
env.vectorBackend = process.env.VECTOR_BACKEND || "atlas";
// "ollama" = real models (default). "fake" = tiny offline embedding, ONLY for automated tests.
env.embeddingProvider = process.env.EMBEDDING_PROVIDER || "ollama";

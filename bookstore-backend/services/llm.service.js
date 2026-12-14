import { ChatOllama } from "@langchain/ollama";
import { env } from "../config.js";

// the chat model (qwen3:8b). think:false turns off the long "thinking" text of qwen3.
export function getChatModel() {
  return new ChatOllama({
    model: env.chatModel,
    baseUrl: env.ollamaBaseUrl,
    temperature: 0.2,
    think: false,
  });
}

// safety net: remove <think>...</think> if the model still prints it
export function cleanModelText(text) {
  return String(text || "")
    .replace(/<think>[\s\S]*?<\/think>/g, "")
    .trim();
}

// message content can be a string or a list of parts
export function contentToText(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content.map((p) => (typeof p === "string" ? p : p?.text || "")).join("");
  }
  return "";
}

export function llmSignal() {
  return AbortSignal.timeout(env.llmTimeoutMs);
}

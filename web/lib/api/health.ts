import { apiRequest } from "./client";
import { zHealth, type Health } from "./schemas";

export function getHealth(): Promise<Health> {
  // The health query owns the retry/backoff policy so the UI can show elapsed
  // warming time instead of multiplying client-level retries.
  return apiRequest("health", zHealth, { retries: 0 });
}

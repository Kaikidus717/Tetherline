import { apiRequest } from "./client";
import { zHealth, type Health } from "./schemas";

export function getHealth(): Promise<Health> {
  return apiRequest("health", zHealth);
}

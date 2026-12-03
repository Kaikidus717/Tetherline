import { apiRequest } from "./client";
import {
  zCloseResponse,
  zMandateStatusResponse,
  zResetResponse,
  zSessionResponse,
  type CloseResponse,
  type MandateStatusResponse,
  type Preset,
  type ResetResponse,
  type SessionResponse,
} from "./schemas";

export function createSession(preset: Preset): Promise<SessionResponse> {
  return apiRequest("session", zSessionResponse, {
    method: "POST",
    body: { preset },
  });
}

export function closeSession(sessionId: string): Promise<CloseResponse> {
  return apiRequest("close", zCloseResponse, {
    method: "POST",
    sessionId,
  });
}

export function resetSession(sessionId: string): Promise<ResetResponse> {
  return apiRequest("reset", zResetResponse, {
    method: "POST",
    sessionId,
  });
}

export function pauseMandate(sessionId: string): Promise<MandateStatusResponse> {
  return apiRequest("pause", zMandateStatusResponse, {
    method: "POST",
    sessionId,
  });
}

export function resumeMandate(
  sessionId: string,
): Promise<MandateStatusResponse> {
  return apiRequest("resume", zMandateStatusResponse, {
    method: "POST",
    sessionId,
  });
}

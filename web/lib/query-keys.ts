export const queryKeys = {
  health: ["sandbox", "health"] as const,
  limits: (sessionId: string) => ["sandbox", "limits", sessionId] as const,
  margin: (sessionId: string) => ["sandbox", "margin", sessionId] as const,
  position: (sessionId: string, assetId?: number) =>
    ["sandbox", "position", sessionId, assetId ?? null] as const,
};

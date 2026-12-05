import { ImageResponse } from "next/og";

export const alt = "Tetherline — a leash for autonomous trading agents";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#0b0d10",
          color: "#e7e9ee",
          padding: 64,
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: 10,
              background: "#7dd3fc",
            }}
          />
          <div style={{ fontSize: 34, fontWeight: 600, letterSpacing: 1 }}>TETHERLINE</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ fontSize: 66, fontWeight: 600, lineHeight: 1.08, maxWidth: 980 }}>
            Give your agent a trading key, not your account.
          </div>
          <div style={{ fontSize: 28, color: "#9aa4b2", maxWidth: 980 }}>
            Mandate and post-trade margin checks. Atomic rollback in a local LiteSVM sandbox.
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 22, color: "#6f7885" }}>
          <span>TETHERLINE</span>
          <span>Local simulation · not live trading</span>
        </div>
      </div>
    ),
    { ...size },
  );
}

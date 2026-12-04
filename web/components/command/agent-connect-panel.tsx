"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useSessionStore } from "@/lib/stores/session-store";

function buildConfig(sessionId: string | null): string {
  return JSON.stringify(
    {
      mcpServers: {
        "tetherline-sandbox": {
          command: "node",
          args: ["/absolute/path/to/Tetherline/mcp/dist/sandbox/index.js"],
          env: {
            TETHERLINE_SANDBOX_URL: "https://tetherline.vercel.app/api/sandbox",
            TETHERLINE_SANDBOX_TIMEOUT_MS: "90000",
            TETHERLINE_SESSION_ID: sessionId ?? "<start a session first>",
          },
        },
      },
    },
    null,
    2,
  );
}

/**
 * Collapsed-by-default MCP setup. The session ID is prefilled when one exists;
 * the secret is never included because the proxy injects it server-side.
 */
export function AgentConnectPanel() {
  const sessionId = useSessionStore((state) => state.sessionId);
  const [copied, setCopied] = useState(false);
  const config = buildConfig(sessionId);

  return (
    <details className="panel">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent">
        <span>
          <span className="block text-[12px] font-semibold text-ink">Connect your agent (MCP)</span>
          <span className="mt-0.5 block text-[10.5px] text-faint">
            Copy a server config; the hosted proxy injects authentication.
          </span>
        </span>
        <span className="text-[10px] text-faint">{sessionId ? "session prefilled" : "no session"}</span>
      </summary>
      <div className="border-t border-line p-3">
        <pre className="mono max-h-64 overflow-auto border border-line bg-raised/40 p-3 text-[10.5px] leading-5 text-muted">
          {config}
        </pre>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              void navigator.clipboard?.writeText(config).then(() => {
                setCopied(true);
                window.setTimeout(() => setCopied(false), 2_000);
              });
            }}
          >
            {copied ? (
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {copied ? "Copied" : "Copy config"}
          </Button>
          <span className="text-[10px] leading-4 text-faint">
            Build the adapter with <span className="mono">corepack pnpm --dir mcp build:sandbox</span>.
          </span>
        </div>
      </div>
    </details>
  );
}

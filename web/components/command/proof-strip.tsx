import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

const items = [
  {
    title: "Real Phoenix + Hawkeye binaries",
    detail: "Every fill runs against the pinned mainnet SBFs inside LiteSVM.",
    href: "/infrastructure",
    external: false,
  },
  {
    title: "Atomic rollback verified",
    detail: "The risk-breach order reverts after the Phoenix CPI with six-field proof.",
    href: "/execution?mode=replay",
    external: false,
  },
  {
    title: "Hosted MCP smoke 17/17",
    detail: "The deployed adapter passed its full lifecycle suite against this stack.",
    href: "https://github.com/Kaikidus717/Tetherline/blob/main/docs/EVIDENCE.md",
    external: true,
  },
];

export function ProofStrip() {
  return (
    <section aria-label="Verified properties" className="grid gap-2 sm:grid-cols-3">
      {items.map((item) => {
        const content = (
          <>
            <span className="flex items-start justify-between gap-2">
              <span className="text-[12px] font-medium text-ink">{item.title}</span>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-faint" aria-hidden="true" />
            </span>
            <span className="mt-1 block text-[10.5px] leading-4 text-faint">{item.detail}</span>
          </>
        );
        const className =
          "block min-h-[64px] border border-line bg-surface px-3 py-2.5 transition-colors hover:border-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";
        return item.external ? (
          <a
            key={item.title}
            href={item.href}
            target="_blank"
            rel="noreferrer"
            className={className}
          >
            {content}
          </a>
        ) : (
          <Link key={item.title} href={item.href} className={className}>
            {content}
          </Link>
        );
      })}
    </section>
  );
}

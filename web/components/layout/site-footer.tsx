import Link from "next/link";

/**
 * One short disclosure line for every page. The full environment disclosure
 * stays on System; this footer is the persistent, non-repeating marker.
 */
export function SiteFooter() {
  return (
    <footer className="mt-8 border-t border-line">
      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-2 px-4 py-4 text-[10.5px] text-faint sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <p>Local LiteSVM simulation. Not live trading.</p>
        <p>Built for the Perps and Prediction Market Solana hackathon.</p>
        <Link
          href="/infrastructure"
          className="inline-flex min-h-11 items-center text-muted underline-offset-4 hover:text-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0"
        >
          Full disclosures
        </Link>
      </div>
    </footer>
  );
}

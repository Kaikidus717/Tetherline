import { MobileBottomNav } from "./mobile-bottom-nav";
import { SiteHeader } from "./site-header";

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background">
      <a
        href="#main-content"
        className="sr-only z-50 border border-line bg-surface px-3 py-2 text-[12px] text-ink focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:rounded-[2px]"
      >
        Skip to main content
      </a>
      <SiteHeader />
      <main
        id="main-content"
        tabIndex={-1}
        className="w-full px-4 pb-[calc(3.5rem+env(safe-area-inset-bottom)+1.25rem)] pt-5 sm:px-6 md:pb-8 lg:px-8 lg:pt-7"
      >
        {children}
      </main>
      <MobileBottomNav />
    </div>
  );
}

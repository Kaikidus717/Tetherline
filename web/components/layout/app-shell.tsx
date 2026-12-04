import { MobileBottomNav } from "./mobile-bottom-nav";
import { SandboxStatus } from "./sandbox-status";
import { SimulationNotice } from "./simulation-notice";
import { SiteHeader } from "./site-header";

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background">
      <a
        href="#main-content"
        className="sr-only z-50 border border-line bg-surface px-3 py-2 text-[12px] text-ink focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:rounded-md"
      >
        Skip to main content
      </a>
      <SiteHeader />
      <SimulationNotice />
      <SandboxStatus />
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-[1440px] px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-6 sm:px-8 md:pb-12 lg:pt-8"
      >
        {children}
      </main>
      <MobileBottomNav />
    </div>
  );
}

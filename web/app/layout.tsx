import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";

import { AppShell } from "@/components/layout/app-shell";

import "./globals.css";
import { Providers } from "./providers";

const plexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-instrument",
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-plex-mono",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://tetherline.vercel.app"),
  title: {
    default: "Tetherline",
    template: "%s · Tetherline",
  },
  description:
    "Risk-bounded execution control for autonomous trading agents on Phoenix, demonstrated in a local LiteSVM sandbox.",
  openGraph: {
    title: "Tetherline",
    description:
      "Give your agent a trading key, not your account. Mandate and post-trade margin checks with atomic rollback.",
    url: "https://tetherline.vercel.app",
    siteName: "Tetherline",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Tetherline",
    description:
      "Give your agent a trading key, not your account. Mandate and post-trade margin checks with atomic rollback.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${plexSans.variable} ${plexMono.variable}`}>
      <body>
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
        <Analytics />
      </body>
    </html>
  );
}

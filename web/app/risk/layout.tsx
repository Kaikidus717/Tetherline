import type { Metadata } from "next";

export const metadata: Metadata = { title: "Limits" };

export default function LimitsLayout({ children }: { children: React.ReactNode }) {
  return children;
}

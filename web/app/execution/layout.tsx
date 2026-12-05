import type { Metadata } from "next";

export const metadata: Metadata = { title: "Execute" };

export default function ExecutionLayout({ children }: { children: React.ReactNode }) {
  return children;
}

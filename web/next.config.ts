import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // The dev tools badge overlaps the sidebar status on small laptop heights.
  devIndicators: false,
};

export default nextConfig;

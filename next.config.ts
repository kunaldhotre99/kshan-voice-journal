import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  outputFileTracingIncludes: {
    "/api/reflect": ["./data/guidance-embeddings.json"],
  },
};

export default nextConfig;

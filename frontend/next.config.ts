import type { NextConfig } from "next";
import path from "path";

const API_ORIGIN = process.env.API_ORIGIN ?? "http://localhost:4100";

const nextConfig: NextConfig = {
  devIndicators: false,
  // Pin the workspace root to the repo root so the sibling `../shared`
  // package resolves during build (it lives outside /frontend).
  turbopack: {
    root: path.join(__dirname, ".."),
  },
  // The shared package ships raw .ts — let Next transpile it.
  transpilePackages: ["@admin/shared"],
  // Same-origin proxy fallback (dev uses NEXT_PUBLIC_API_BASE_URL direct CORS).
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_ORIGIN}/api/:path*` }];
  },
};

export default nextConfig;

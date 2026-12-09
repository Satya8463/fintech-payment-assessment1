import type { NextConfig } from "next";

const backendUrl = process.env.PAYMENTS_API_URL ?? "http://localhost:3000";

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      { source: "/api/payments", destination: `${backendUrl}/api/payments` },
      { source: "/api/payments/:path*", destination: `${backendUrl}/api/payments/:path*` }
    ];
  }
};

export default nextConfig;

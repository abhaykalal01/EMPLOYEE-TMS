import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const BACKEND_URL = process.env.BACKEND_URL || "http://localhost:5000";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactCompiler: true,
  webpack(config) {
    config.resolve.alias = {
      ...config.resolve.alias,
      "@": path.resolve(__dirname, "src"),
    };
    return config;
  },
  turbopack: {
    root: __dirname,
    resolveAlias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  // Proxy the /api/* surface to the Node.js backend so client components
  // (NotificationBell, email-test page) keep calling relative /api URLs
  // exactly as they did in the monolith — cookies flow through unchanged.
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${BACKEND_URL}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;

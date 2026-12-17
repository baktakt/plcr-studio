import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  webpack: (config) => {
    // Excalidraw uses canvas which needs special handling
    config.resolve.fallback = {
      ...config.resolve.fallback,
      canvas: false,
      encoding: false,
    };
    return config;
  },
  // Acknowledge webpack config exists (required in Next.js 16 with Turbopack)
  turbopack: {},
  experimental: {
    // proxy.ts runs on every API route, and Next.js then cuts request bodies off at 10 MB.
    // A masked edit sends a lossless 2K PNG, its mask and up to four product photos as
    // base64, which can reach about 20 MB.
    proxyClientMaxBodySize: "32mb",
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
        pathname: '/**',
      },
    ],
  },
};

export default nextConfig;

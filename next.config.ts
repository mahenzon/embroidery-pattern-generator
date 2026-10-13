import type { NextConfig } from "next";

const basePath =
  process.env.BASE_PATH !== undefined ? process.env.BASE_PATH : "";
const staticExport = process.env.OUTPUT_MODE === "export";

const nextConfig: NextConfig = {
  turbopack: { root: process.cwd() },
  output: staticExport ? "export" : undefined,
  trailingSlash: staticExport,
  env: { NEXT_PUBLIC_BASE_PATH: basePath },

  ...(basePath && {
    basePath,
    assetPrefix: basePath,
  }),

  images: {
    dangerouslyAllowSVG: true,
    ...(staticExport && {
      unoptimized: true,
    }),
  },
  allowedDevOrigins: ["*"],

  devIndicators: false,
  poweredByHeader: false,
  reactStrictMode: true,
};

export default nextConfig;

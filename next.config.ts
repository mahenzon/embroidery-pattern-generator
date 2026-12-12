import type { NextConfig } from "next";

const basePath = process.env.BASE_PATH ?? "";
const output = process.env.OUTPUT_MODE;
const staticExport = output === "export";

const nextConfig: NextConfig = {
  turbopack: { root: process.cwd() },
  output: staticExport || output === "standalone" ? output : undefined,
  trailingSlash: staticExport,
  env: {
    NEXT_PUBLIC_BASE_PATH: basePath,
    NEXT_PUBLIC_TRAILING_SLASH: String(staticExport),
  },

  ...(basePath && {
    basePath,
    assetPrefix: basePath,
  }),

  images: { unoptimized: staticExport },
  allowedDevOrigins: ["*"],

  devIndicators: false,
  poweredByHeader: false,
  reactStrictMode: true,
};

export default nextConfig;

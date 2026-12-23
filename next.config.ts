import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // PDF reports are made on the server. pdfkit reads files of its own, so it can't be bundled.
  serverExternalPackages: ["pdfkit"],
  outputFileTracingIncludes: {
    "/insights/reports/export": ["./src/features/insights/reports/fonts/*"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

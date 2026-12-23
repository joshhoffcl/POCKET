import type { NextConfig } from "next";

// Photos come straight from Supabase, and so does the signal that something changed.
const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const contentSecurityPolicy = [
  "default-src 'self'",
  // shortcut: allows inline scripts, because pages are partly made at build time and those can't carry a nonce.
  // Scripts from other sites stay blocked. Move to nonces if POCKET ever shows HTML that people wrote.
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' blob: data: ${supabase}`,
  `connect-src 'self' ${supabase} ${supabase.replace(/^http/, "ws")}`,
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // Read while compiling, so every file of one build has the same. The service worker is new when this is.
  env: { NEXT_PUBLIC_BUILD: Date.now().toString(36) },
  async headers() {
    // Phone previews show the development server in a frame.
    if (process.env.NODE_ENV !== "production") return [];
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: contentSecurityPolicy },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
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

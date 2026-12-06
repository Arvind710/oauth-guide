import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // Off: with it on, each page embedded a second copy of its data (Gmail: 383 KB of HTML, 224 KB of React data,
  // the guide twice). Off, the guide ships once (271 KB, 112 KB) and links prefetch per link as before.
  partialPrefetching: false,
  // Guide JSON is read at request time; make sure it ships with every server route.
  outputFileTracingIncludes: {
    "/*": ["./data/library/*.json", "./data/samples/*.json"],
    "/**/*": ["./data/library/*.json", "./data/samples/*.json"],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
  async rewrites() {
    return [{ source: "/guides/:slug.md", destination: "/guides/:slug/md" }];
  },
  // The timeline prototype became the main guide format.
  async redirects() {
    return [
      { source: "/lab/:slug.md", destination: "/guides/:slug.md", permanent: true },
      { source: "/lab/:slug", destination: "/guides/:slug", permanent: true },
      // The process page moved into the repository docs (README → Product decisions).
      {
        source: "/how-it-was-built",
        destination: "https://github.com/Arvind710/oauth-guide/blob/main/docs/product-decisions.md",
        permanent: false,
      },
    ];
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

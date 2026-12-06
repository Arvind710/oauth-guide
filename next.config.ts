import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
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

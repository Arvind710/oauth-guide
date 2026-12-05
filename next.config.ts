import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Guide JSON is read at request time; make sure it ships with every server route.
  outputFileTracingIncludes: {
    "/*": ["./data/library/*.json", "./data/samples/*.json"],
    "/**/*": ["./data/library/*.json", "./data/samples/*.json"],
  },
  async rewrites() {
    return [{ source: "/guides/:slug.md", destination: "/guides/:slug/md" }];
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

/**
 * Canonical site URL for permalinks, Markdown and llms.txt.
 * `VERCEL_PROJECT_PRODUCTION_URL` is not used: it names the project's
 * shortest production domain, which is not the published one.
 */
export const CANONICAL_URL = "https://oauth-path-guides.vercel.app";

export function siteUrl(): string {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, "");
  return process.env.VERCEL ? CANONICAL_URL : "http://localhost:3000";
}

export const guidePath = (slug: string, version?: string) =>
  version ? `/guides/${slug}/v/${version}` : `/guides/${slug}`;

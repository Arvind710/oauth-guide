/**
 * Canonical site URL for permalinks, Markdown and llms.txt.
 * `VERCEL_PROJECT_PRODUCTION_URL` is not used: it names the project's
 * shortest production domain, which is not the published one.
 */
/** The public source repository. */
export const REPO_URL = "https://github.com/Arvind710/oauth-path";

export const CANONICAL_URL = "https://oauth-path-guides.vercel.app";

export function siteUrl(): string {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, "");
  return process.env.VERCEL ? CANONICAL_URL : "http://localhost:3000";
}

export const guidePath = (slug: string, version?: string) =>
  version ? `/guides/${slug}/v/${version}` : `/guides/${slug}`;

/**
 * Base for absolute metadata URLs (Open Graph image, canonical). Preview
 * deployments use their own branch URL so a preview's link preview shows the
 * preview's image; everything else uses `siteUrl()`.
 */
export function metadataBase(): URL {
  const branch = process.env.VERCEL_BRANCH_URL;
  if (process.env.VERCEL_ENV === "preview" && branch) return new URL(`https://${branch}`);
  return new URL(siteUrl());
}

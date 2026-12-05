/**
 * Canonical site URL for permalinks, Markdown and llms.txt: the production
 * domain on Vercel (system variable), otherwise the local dev server.
 */
export function siteUrl(): string {
  const prod = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (prod) return `https://${prod}`;
  return process.env.SITE_URL ?? "http://localhost:3000";
}

export const guidePath = (slug: string, version?: string) =>
  version ? `/guides/${slug}/v/${version}` : `/guides/${slug}`;

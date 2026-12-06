import { loadGuideVersion } from "@/lib/guides";
import { guideOgImage, OG_ALT, OG_SIZE } from "@/lib/og";

/** Link-preview image for one guide version (A29). */
export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = OG_ALT;

export default async function Image({ params }: { params: Promise<{ slug: string; version: string }> }) {
  const { slug, version } = await params;
  return guideOgImage((await loadGuideVersion(slug, version))?.guide ?? null);
}

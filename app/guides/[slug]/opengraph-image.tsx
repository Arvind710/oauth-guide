import { loadGuide } from "@/lib/guides";
import { loadLabGuide } from "@/lib/lab/load";
import { guideOgImage, OG_ALT, OG_SIZE, timelineOgImage } from "@/lib/og";

/** Link-preview image for the latest guide (A29). */
export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = OG_ALT;

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const timeline = loadLabGuide(slug);
  if (timeline) return timelineOgImage(timeline);
  return guideOgImage((await loadGuide(slug))?.guide ?? null);
}

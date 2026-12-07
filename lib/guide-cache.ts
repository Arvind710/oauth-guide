import { cacheLife, cacheTag, revalidateTag } from "next/cache";
import { generatedGuides, loadGuide, loadGuideVersion, timelineOf, type GuideSummary } from "@/lib/guides";
import { loadLabGuide } from "@/lib/lab/load";
import type { Guide } from "@/lib/schema/guide";
import type { LabGuide } from "@/lib/schema/guide-v2";

/**
 * Cached reads behind the guide pages (A41). A guide changes only when a new
 * version is saved, so its page is cached and that save clears it; the cache
 * life is a backstop (e.g. a guide deleted from the command line drops out
 * within the hour).
 */
export const guideTag = (slug: string) => `guide:${slug}`;
export const GUIDE_LIST_TAG = "guides";

export type GuidePageData =
  { kind: "timeline"; timeline: LabGuide } | { kind: "earlier"; guide: Guide; source: "library" | "live" | "sample" };

/** What /guides/<slug> shows: the bundled timeline, a generated guide's timeline, or the earlier format. */
export async function guidePageData(slug: string): Promise<GuidePageData | null> {
  "use cache";
  cacheTag(guideTag(slug));
  cacheLife("hours");
  const bundled = loadLabGuide(slug);
  if (bundled) return { kind: "timeline", timeline: bundled };
  const loaded = await loadGuide(slug);
  if (!loaded) return null;
  // Every generated guide shows in the timeline format; only the earlier library format (Outlook)
  // keeps its view. A generated guide that can't convert is not served in an older layout: a test
  // checks every stored guide converts, and the page treats a failure as not found.
  if (loaded.source === "library") return { kind: "earlier", guide: loaded.guide, source: loaded.source };
  const timeline = timelineOf(loaded.guide);
  return timeline ? { kind: "timeline", timeline } : null;
}

/** A permalinked version never changes (A5); only "is it still the latest" does, so that comes from guidePageData. */
export async function guideVersionData(slug: string, version: string) {
  "use cache";
  cacheTag(guideTag(slug));
  cacheLife("days");
  const loaded = await loadGuideVersion(slug, version);
  if (!loaded) return null;
  const latest = await loadGuide(slug);
  return { ...loaded, isLatest: latest?.guide.version === version };
}

/** The home page's list of generated guides. */
export async function generatedGuideList(): Promise<GuideSummary[]> {
  "use cache";
  cacheTag(GUIDE_LIST_TAG);
  cacheLife("hours");
  return generatedGuides();
}

/** After a save: the guide's pages and the home list show it on the next request. */
export function guideChanged(slug: string): void {
  try {
    revalidateTag(guideTag(slug.replace(/~.*$/, "")), { expire: 0 });
    revalidateTag(GUIDE_LIST_TAG, { expire: 0 });
  } catch (e) {
    // Outside a request (scripts, tests) there is no cache to clear.
    if (process.env.VERCEL) console.warn("guideChanged: could not revalidate", slug, e);
  }
}

"use server";

import { refresh, updateTag } from "next/cache";
import { GUIDE_LIST_TAG, guideTag } from "@/lib/guide-cache";
import { isSlug, loadGuide } from "@/lib/guides";

/** How long after a save the browser may ask for its pages to be refreshed. */
const RECENT_MS = 15 * 60_000;

/**
 * Called by the run page when its guide is saved, just before it opens the guide. The server already
 * has the new guide; the browser may not: it keeps pages it has shown or loaded ahead (the home list
 * without this guide, an earlier version of the guide page) and shows them again on Back or on the
 * next visit. updateTag and refresh() from a Server Action clear those (Next 16 docs, "refresh").
 * Only for a guide saved in the last 15 minutes, so the action can't be used to empty the cache.
 */
export async function guideSaved(slug: string): Promise<void> {
  if (!isSlug(slug)) return;
  const loaded = await loadGuide(slug).catch(() => null);
  if (!loaded || loaded.source !== "live") return;
  if (Date.now() - Date.parse(loaded.guide.meta.generatedAt) > RECENT_MS) return;
  updateTag(guideTag(slug));
  updateTag(GUIDE_LIST_TAG);
  refresh();
}

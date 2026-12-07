import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { GuideView } from "@/components/guide/guide-view";
import { GuideSkeleton } from "@/components/guide/guide-skeleton";
import { TimelinePage } from "@/components/lab/timeline-page";
import { timelineOf } from "@/lib/guides";
import { guideVersionData } from "@/lib/guide-cache";
import { loadLabGuide } from "@/lib/lab/load";
import { shareDescription, shareTitle } from "@/lib/share";
import { siteUrl } from "@/lib/site";

export async function generateMetadata(props: PageProps<"/guides/[slug]/v/[version]">): Promise<Metadata> {
  const { slug, version } = await props.params;
  const loaded = await guideVersionData(slug, version);
  if (!loaded) return { title: "Guide version not found" };
  const g = loaded.guide;
  return {
    title: `${g.resolved.product} OAuth app path (version ${version.slice(-6)})`,
    description: shareDescription(g),
    openGraph: {
      title: shareTitle(g),
      description: shareDescription(g),
      type: "article",
      url: `/guides/${slug}/v/${version}`,
    },
    twitter: { card: "summary_large_image", title: shareTitle(g), description: shareDescription(g) },
    alternates: { canonical: `/guides/${slug}` },
  };
}

async function Version({ params }: { params: PageProps<"/guides/[slug]/v/[version]">["params"] }) {
  const { slug, version } = await params;
  const loaded = await guideVersionData(slug, version);
  if (!loaded) notFound();
  // Generated guides' versions show in the timeline format like every guide; only the earlier
  // library format (Outlook) keeps its own view.
  const timeline = loaded.source !== "library" ? timelineOf(loaded.guide) : undefined;
  if (timeline)
    return (
      <TimelinePage
        guide={timeline}
        {...(loaded.isLatest ? {} : { olderVersion: { date: loaded.guide.meta.generatedAt.slice(0, 10) } })}
      />
    );
  if (loaded.source !== "library") notFound();
  return (
    <GuideView
      guide={loaded.guide}
      source={loaded.source}
      siteUrl={siteUrl()}
      permalink
      isLatest={!loadLabGuide(slug) && loaded.isLatest}
    />
  );
}

/** Permanent link to one guide version (A5): never changes after a regeneration. */
export default function GuideVersionPage(props: PageProps<"/guides/[slug]/v/[version]">) {
  return (
    <Suspense fallback={<GuideSkeleton />}>
      <Version params={props.params} />
    </Suspense>
  );
}

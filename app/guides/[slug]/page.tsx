import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { GuideView } from "@/components/guide/guide-view";
import { GuideSkeleton } from "@/components/guide/guide-skeleton";
import { TimelinePage } from "@/components/lab/timeline-page";
import { loadLabGuide } from "@/lib/lab/load";
import { loadGuide } from "@/lib/guides";
import { shareDescription, shareTitle } from "@/lib/share";
import { siteUrl } from "@/lib/site";

export async function generateMetadata(props: PageProps<"/guides/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const timeline = loadLabGuide(slug);
  if (timeline) {
    const title = timeline.headline ?? `${timeline.product} OAuth app guide`;
    const description = timeline.tagline ?? timeline.intro;
    return {
      title,
      description,
      openGraph: { title, description, type: "article", url: `/guides/${slug}` },
      twitter: { card: "summary_large_image", title, description },
      alternates: { types: { "text/markdown": `/guides/${slug}.md` } },
    };
  }
  const loaded = await loadGuide(slug);
  if (!loaded) return { title: "Guide not found" };
  const g = loaded.guide;
  return {
    title: `${g.resolved.product} OAuth app path`,
    description: shareDescription(g),
    openGraph: { title: shareTitle(g), description: shareDescription(g), type: "article", url: `/guides/${g.slug}` },
    twitter: { card: "summary_large_image", title: shareTitle(g), description: shareDescription(g) },
    alternates: { types: { "text/markdown": `/guides/${g.slug}.md` } },
  };
}

async function Latest({ params }: { params: PageProps<"/guides/[slug]">["params"] }) {
  const { slug } = await params;
  // Library guides in the timeline format come from the bundle; the rest load per request.
  const timeline = loadLabGuide(slug);
  if (timeline) return <TimelinePage guide={timeline} />;
  await connection();
  const loaded = await loadGuide(slug);
  if (!loaded) notFound();
  return <GuideView guide={loaded.guide} source={loaded.source} siteUrl={siteUrl()} permalink={false} isLatest />;
}

export default function GuidePage(props: PageProps<"/guides/[slug]">) {
  return (
    <Suspense fallback={<GuideSkeleton />}>
      <Latest params={props.params} />
    </Suspense>
  );
}

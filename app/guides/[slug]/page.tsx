import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { GuideView } from "@/components/guide/guide-view";
import { GuideSkeleton } from "@/components/guide/guide-skeleton";
import { TimelinePage } from "@/components/lab/timeline-page";
import { guidePageData } from "@/lib/guide-cache";
import { generatedGuides } from "@/lib/guides";
import { labSlugs } from "@/lib/lab/load";
import { shareDescription, shareTitle } from "@/lib/share";
import { siteUrl } from "@/lib/site";

/**
 * Every guide known at deploy time is built in full: the tested guides and the
 * generated ones in storage. A guide generated later renders from cached data
 * until the next deploy (A41).
 */
export async function generateStaticParams() {
  const generated = await generatedGuides().catch(() => []);
  const slugs = new Set([...labSlugs(), ...generated.map((g) => g.slug)]);
  return [...slugs].map((slug) => ({ slug }));
}

export async function generateMetadata(props: PageProps<"/guides/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const data = await guidePageData(slug);
  if (!data) return { title: "Guide not found" };
  if (data.kind === "timeline") {
    const t = data.timeline;
    const title = t.headline ?? `${t.product} OAuth app guide`;
    const description = t.tagline ?? t.intro;
    return {
      title,
      description,
      openGraph: { title, description, type: "article", url: `/guides/${slug}` },
      twitter: { card: "summary_large_image", title, description },
      alternates: { types: { "text/markdown": `/guides/${slug}.md` } },
    };
  }
  const g = data.guide;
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
  const data = await guidePageData(slug);
  if (!data) notFound();
  // Generated guides show in the timeline format too (A37); Outlook and non-OAuth 2.0 guides keep the earlier one.
  if (data.kind === "timeline") return <TimelinePage guide={data.timeline} />;
  return <GuideView guide={data.guide} source={data.source} siteUrl={siteUrl()} permalink={false} isLatest />;
}

export default function GuidePage(props: PageProps<"/guides/[slug]">) {
  return (
    <Suspense fallback={<GuideSkeleton />}>
      <Latest params={props.params} />
    </Suspense>
  );
}

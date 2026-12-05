import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { GuideView } from "@/components/guide/guide-view";
import { GuideSkeleton } from "@/components/guide/guide-skeleton";
import { loadGuide } from "@/lib/guides";
import { siteUrl } from "@/lib/site";

export async function generateMetadata(props: PageProps<"/guides/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const loaded = await loadGuide(slug);
  if (!loaded) return { title: "Guide not found" };
  const g = loaded.guide;
  const verdict = g.sections.verdict.byStage.map((v) => `${v.stage}: ${v.difficulty.replace("_", " ")}`).join(" · ");
  return {
    title: `${g.resolved.product} OAuth app path`,
    description: `${g.resolved.product}: review, wait, cost and blockers for an approved OAuth app. ${verdict}`,
    alternates: { types: { "text/markdown": `/guides/${g.slug}.md` } },
  };
}

async function Latest({ params }: { params: PageProps<"/guides/[slug]">["params"] }) {
  await connection();
  const { slug } = await params;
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

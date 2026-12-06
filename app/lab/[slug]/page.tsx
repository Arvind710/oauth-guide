import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LabGuideView } from "@/components/lab/lab-guide";
import { labSlugs, loadLabGuide } from "@/lib/lab/load";

/** Prototype of the timeline guide format (`/lab/<slug>`): unlisted and not indexed until approved. */
export function generateStaticParams() {
  return labSlugs().map((slug) => ({ slug }));
}

export async function generateMetadata(props: PageProps<"/lab/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const g = loadLabGuide(slug);
  return {
    title: g ? `${g.product}: from zero to an approved OAuth app (prototype)` : "Not found",
    robots: { index: false, follow: false },
  };
}

export default async function LabPage(props: PageProps<"/lab/[slug]">) {
  const { slug } = await props.params;
  const g = loadLabGuide(slug);
  if (!g) notFound();
  return (
    <article className="mx-auto w-full max-w-5xl px-4 py-8">
      <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        Prototype · new guide format · reviewed {g.lastReviewed}
      </p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight">{g.product}: from zero to an approved OAuth app</h1>
      <p className="mt-3 max-w-prose text-muted-foreground">{g.intro}</p>
      <div className="mt-8">
        <LabGuideView guide={g} />
      </div>
    </article>
  );
}

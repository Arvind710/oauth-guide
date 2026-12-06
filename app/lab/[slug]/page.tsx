import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LabCopilotDock } from "@/components/lab/lab-copilot";
import { LabProvider } from "@/components/lab/lab-context";
import { LabGuideView } from "@/components/lab/lab-guide";
import { LabShare } from "@/components/lab/lab-share";
import { LabToc } from "@/components/lab/lab-toc";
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

/** Same three columns as v1 guides: on this page · the guide · the copilot. */
export default async function LabPage(props: PageProps<"/lab/[slug]">) {
  const { slug } = await props.params;
  const g = loadLabGuide(slug);
  if (!g) notFound();
  return (
    <LabProvider guide={g}>
      <div
        data-lab-guide=""
        className="mx-auto grid max-w-[90rem] gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[13rem_minmax(0,1fr)] xl:grid-cols-[13rem_minmax(0,1fr)_19rem]"
      >
        <LabToc />
        <article className="min-w-0">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Prototype · new guide format · reviewed {g.lastReviewed}
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">{g.product}: from zero to an approved OAuth app</h1>
          <p className="mt-3 max-w-prose text-muted-foreground">{g.intro}</p>
          <div className="mt-4">
            <LabShare />
          </div>
          <div className="mt-8">
            <LabGuideView />
          </div>
        </article>
        <LabCopilotDock />
      </div>
    </LabProvider>
  );
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LabProvider } from "@/components/lab/lab-context";
import { LabGuideView } from "@/components/lab/lab-guide";
import { LabHeader } from "@/components/lab/lab-header";
import { LabLayout } from "@/components/lab/lab-layout";
import { labSlugs, loadLabGuide } from "@/lib/lab/load";

/** Timeline guide prototype (`/lab/<slug>`): unlisted and not indexed until approved. */
export function generateStaticParams() {
  return labSlugs().map((slug) => ({ slug }));
}

export async function generateMetadata(props: PageProps<"/lab/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const g = loadLabGuide(slug);
  return {
    title: g ? (g.headline ?? `${g.product}: from zero to an approved OAuth app`) : "Not found",
    robots: { index: false, follow: false },
  };
}

/** Same three columns as v1 guides (on this page · the guide · the copilot); either side panel can be closed. */
export default async function LabPage(props: PageProps<"/lab/[slug]">) {
  const { slug } = await props.params;
  const g = loadLabGuide(slug);
  if (!g) notFound();
  return (
    <LabProvider guide={g}>
      <LabLayout>
        <LabHeader />
        <div className="mt-10">
          <LabGuideView />
        </div>
      </LabLayout>
    </LabProvider>
  );
}

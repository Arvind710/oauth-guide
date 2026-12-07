import Link from "next/link";
import type { LabGuide } from "@/lib/schema/guide-v2";
import { LabProvider } from "./lab-context";
import { LabGuideView } from "./lab-guide";
import { LabHeader } from "./lab-header";
import { LabLayout } from "./lab-layout";

/** A timeline guide page: on this page · the guide · the copilot, either side panel closable. */
export function TimelinePage({ guide, olderVersion }: { guide: LabGuide; olderVersion?: { date: string } }) {
  return (
    <LabProvider guide={guide}>
      <LabLayout>
        {olderVersion && (
          <p className="mb-6 rounded-lg border bg-muted/50 px-4 py-3 text-sm" role="note">
            An earlier version of this guide, from {olderVersion.date}.{" "}
            <Link href={`/guides/${guide.slug}`} className="font-medium underline underline-offset-2">
              See the latest
            </Link>
          </p>
        )}
        <LabHeader />
        <div className="mt-10">
          <LabGuideView />
        </div>
      </LabLayout>
    </LabProvider>
  );
}

import type { LabGuide } from "@/lib/schema/guide-v2";
import { LabProvider } from "./lab-context";
import { LabGuideView } from "./lab-guide";
import { LabHeader } from "./lab-header";
import { LabLayout } from "./lab-layout";

/** A timeline guide page: on this page · the guide · the copilot, either side panel closable. */
export function TimelinePage({ guide }: { guide: LabGuide }) {
  return (
    <LabProvider guide={guide}>
      <LabLayout>
        <LabHeader />
        <div className="mt-10">
          <LabGuideView />
        </div>
      </LabLayout>
    </LabProvider>
  );
}

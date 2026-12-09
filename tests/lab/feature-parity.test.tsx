import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LabProvider } from "@/components/lab/lab-context";
import { LabGuideView } from "@/components/lab/lab-guide";
import { LabHeader } from "@/components/lab/lab-header";
import { LabToc } from "@/components/lab/lab-toc";
import { toTimeline } from "@/lib/agent/to-timeline";
import { loadLabGuide } from "@/lib/lab/load";
import { Guide } from "@/lib/schema/guide";
import type { LabGuide } from "@/lib/schema/guide-v2";
vi.mock("next/navigation", () => ({ usePathname: () => "/guides/x", useRouter: () => ({ push: () => undefined }) }));
const render = (guide: LabGuide) =>
  renderToStaticMarkup(
    <LabProvider guide={guide} defaultOpen>
      <LabHeader />
      <LabToc />
      <LabGuideView />
    </LabProvider>,
  );
const F: [string, RegExp][] = [
  ["quote links", /:~:text=/],
  ["diagram corner", /Stage →/],
  ["phase bar", /Where the time goes/],
  ["key", /Key:/],
  ["have these ready", /Have these ready/],
  ["app details", /Your app&#x27;s details|Your app's details/],
  ["questions", /question/i],
  ["time basis", /Time is/],
  ["done checkbox", /Done/],
  ["stuck", /Stuck\?/],
  ["pitfalls/blocker", /known blocker/],
  ["code block", /<pre/],
  ["scope link", /scopes/i],
  ["ask provider", /If you need to ask/],
  ["how we know", /How we know|Evidence/],
  ["copy actions", /Copy/],
  ["agent hand-off", /agent/i],
  ["last checked", /checked/i],
  ["measured tag", /Measured|measured/],
  ["tags", /Tested|Official|Reported/],
  ["app logo", /data-app-logo/],
];
/**
 * Generated guides use the same page as the tested ones. Every feature a reader
 * gets on a tested guide must also appear on a generated one (EC-L parity).
 * Not compared: screenshots (only from our hands-on runs) and "You should see"
 * lines (newer runs write them; the two recorded samples predate that).
 */
describe("generated guides have the tested guides' features", () => {
  const tested = ["gmail", "github"].map((s) => render(loadLabGuide(s)!));
  const generated = ["github", "gmail"].map((s) =>
    render(toTimeline(Guide.parse(JSON.parse(readFileSync(`data/samples/${s}.json`, "utf8"))))!),
  );
  it.each(F)("%s", (_name, re) => {
    for (const h of tested) expect(h).toMatch(re);
    for (const h of generated) expect(h).toMatch(re);
  });
});

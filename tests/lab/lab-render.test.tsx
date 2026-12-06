import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LabGuideView } from "@/components/lab/lab-guide";
import { loadLabGuide } from "@/lib/lab/load";

const g = loadLabGuide("gmail")!;

describe("Lab guide view", () => {
  it("renders with hands-on media", () => {
    const out = renderToStaticMarkup(<LabGuideView guide={g} />);
    expect(out).toMatch(/<img[^>]+src="\/evidence\/lg-/);
  });

  it("renders without any media, as a live guide without a hands-on run would", () => {
    const bare = structuredClone(g);
    for (const p of bare.phases) for (const s of p.steps) s.media = [];
    const out = renderToStaticMarkup(<LabGuideView guide={bare} />);
    expect(out).not.toMatch(/<img[^>]+src="\/evidence\//);
    expect(out).toContain(g.phases[0].steps[0].title);
  });
});

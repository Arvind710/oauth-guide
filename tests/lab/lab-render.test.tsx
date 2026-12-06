import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LabProvider } from "@/components/lab/lab-context";
import { LabGuideView } from "@/components/lab/lab-guide";
import { LabToc } from "@/components/lab/lab-toc";
import { loadLabGuide } from "@/lib/lab/load";
import type { LabGuide } from "@/lib/schema/guide-v2";

vi.mock("next/navigation", () => ({ usePathname: () => "/lab/gmail", useRouter: () => ({ push: () => undefined }) }));

const g = loadLabGuide("gmail")!;
const render = (guide: LabGuide, defaultOpen = true) =>
  renderToStaticMarkup(
    <LabProvider guide={guide} defaultOpen={defaultOpen}>
      <LabToc />
      <LabGuideView />
    </LabProvider>,
  );

describe("Lab guide view", () => {
  it("renders with hands-on media", () => {
    expect(render(g)).toMatch(/<img[^>]+src="\/evidence\/lg-/);
  });

  it("renders without any media, as a live guide without a hands-on run would", () => {
    const bare = structuredClone(g);
    for (const p of bare.phases) for (const s of p.steps) s.media = [];
    const out = render(bare);
    expect(out).not.toMatch(/<img[^>]+src="\/evidence\//);
    expect(out).toContain(g.phases[0].steps[0].title);
  });

  it("opens only the step you are on by default, and marks it", () => {
    const out = render(g, false);
    const open = out.match(/aria-expanded="true"/g) ?? [];
    expect(open).toHaveLength(1);
    expect(out).toContain("You are here");
    expect(out.match(/aria-expanded="false"/g)!.length).toBeGreaterThan(10);
  });

  it("lists every step on the path in “On this page”", () => {
    const out = render(g, false);
    expect(out).toContain('aria-label="On this page"');
    for (const s of g.phases[0].steps) expect(out).toContain(`href="#step-${s.id}"`);
  });

  it("offers every way to hand a task to an agent", () => {
    const out = render(g);
    expect(out).toContain("Hand this to your agent");
    expect(out).toContain("Other ways to send this task to your agent");
    expect(out).not.toMatch(/Paste into a browser agent such as Claude in Chrome/);
  });
});

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LabProvider } from "@/components/lab/lab-context";
import { LabGuideView } from "@/components/lab/lab-guide";
import { LabHeader } from "@/components/lab/lab-header";
import { LabLayout } from "@/components/lab/lab-layout";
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

describe("Lab page, round 3", () => {
  const page = (guide = g) =>
    renderToStaticMarkup(
      <LabProvider guide={guide}>
        <LabLayout>
          <LabHeader />
          <LabGuideView />
        </LabLayout>
      </LabProvider>,
    );

  it("leads with the developer's goal, when it was checked, and how to use the page", () => {
    const out = page();
    expect(out).toContain("Let your users connect their Gmail to your app");
    expect(out).toContain("Checked step by step in Google&#x27;s console on 6 December 2026.");
    expect(out).toContain("Answer three questions below to get your steps.");
    expect(out).toContain("Skip to the steps");
  });

  it("drops our own words: no “prototype”, no “path” for the reader", () => {
    const text = page().replace(/<[^>]+>/g, " ");
    expect(text).not.toMatch(/prototype|new guide format/i);
    expect(text).not.toMatch(/\byour path\b|path picker|at a glance/i);
  });

  it("explains each section before the steps", () => {
    const out = page();
    expect(out).toContain("Start here: three questions about your app");
    expect(out).toContain("Your steps on one map");
    expect(out).toContain("Point at or tap a step for details.");
    expect(out).toContain("Have these ready");
    expect(out).toContain("Your app&#x27;s details");
  });

  it("starts with “On this page” open and the copilot closed", () => {
    const out = page();
    expect(out).toContain('aria-label="Close On this page"');
    expect(out).not.toContain('aria-label="Guide copilot"');
    expect(out).toContain("Ask the copilot");
  });

  it("keeps the key to the map's symbols on the page", () => {
    expect(page()).toContain("Key:");
  });

  it("answers “how do I get this?” in place, with a link to the full step", () => {
    const out = page();
    expect(out).toContain("How to get it: step");
    expect(out).toMatch(/Full instructions: go to step \d+/);
    expect(out).not.toMatch(/>How<\/a>/);
  });

  it("asks for the app's details while they are still the examples", () => {
    expect(page()).toContain("These are examples.");
  });
});

import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LabProvider } from "@/components/lab/lab-context";
import { LabGuideView } from "@/components/lab/lab-guide";
import { LabHeader } from "@/components/lab/lab-header";
import { LabLayout } from "@/components/lab/lab-layout";
import { LabToc } from "@/components/lab/lab-toc";
import { toTimeline } from "@/lib/agent/to-timeline";
import { loadLabGuide } from "@/lib/lab/load";
import { Guide } from "@/lib/schema/guide";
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

  it("leads with what it is, when it was tested, and what you end up with", () => {
    const out = page();
    expect(out).toContain("Gmail · Google OAuth");
    expect(out).toContain("Tested in Google&#x27;s console, 6 Dec 2026");
    expect(out).toContain("Let your users connect their Gmail to your app");
    expect(out).toContain("make your first Gmail API call");
    expect(out).toContain("You need a Google account");
    expect(out).not.toContain("Start at step 1"); // removed (review 2026-12-07); "Continue at step N" once started
  });

  it("puts the three ways to use the page next to each other", () => {
    const out = page();
    expect(out).toContain("Copy link");
    expect(out).toContain("Hand the setup to your agent");
    expect(out).toContain("Ask a question");
  });

  it("shows three figures for the default answers", () => {
    const out = page();
    expect(out).toContain("to your first working connection");
    expect(out).toMatch(/\d+–\d+ weeks/);
    expect(out).toContain("to launch publicly, mostly waiting on Google");
    expect(out).toMatch(/\d+ of \d+ steps/);
  });

  it("drops our own words: no “prototype”, no “path” for the reader", () => {
    const text = page().replace(/<[^>]+>/g, " ");
    expect(text).not.toMatch(/prototype|new guide format/i);
    expect(text).not.toMatch(/\byour path\b|path picker/i);
  });

  it("explains each section before the steps", () => {
    const out = page();
    expect(out).toContain("Start here: three questions about your app");
    expect(out).toContain("Your guide at a glance");
    expect(out).toContain("Point at or tap a step for details.");
    expect(out).toContain("Have these ready");
    expect(out).toContain("Your app&#x27;s details");
  });

  it("starts with “On this page” open and the copilot closed", () => {
    const out = page();
    expect(out).toContain('aria-label="Close On this page"');
    expect(out).not.toContain('aria-label="Guide copilot"');
    // Opened from the site header's "Ask the copilot" or the guide's "Ask a question"; no floating button.
    expect(out).toContain("Ask a question");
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

  it("folds the app's details to one line, marked as examples until changed", () => {
    const out = page();
    expect(out).toContain("examples");
    expect(out).toContain("Add yours");
    expect(out).not.toContain("Type these once.");
  });
});

describe("the timeline format is the main guide", () => {
  it("/guides/gmail renders the timeline page; /lab redirects there", async () => {
    const page = await import("@/app/guides/[slug]/page");
    const { TimelinePage } = await import("@/components/lab/timeline-page");
    const { loadLabGuide } = await import("@/lib/lab/load");
    expect(page.default).toBeTypeOf("function");
    const out = renderToStaticMarkup(<TimelinePage guide={loadLabGuide("gmail")!} />);
    expect(out).toContain("Let your users connect their Gmail to your app");
    expect(out).toContain("data-lab-guide");
    const config = (await import("@/next.config")).default;
    const redirects = await config.redirects!();
    expect(redirects).toContainEqual({ source: "/lab/:slug", destination: "/guides/:slug", permanent: true });
  });
});

describe("Researched guides on the page", () => {
  const t = toTimeline(Guide.parse(JSON.parse(readFileSync("data/samples/gmail.json", "utf8"))))!;

  it("marks known blockers with the warning, says the guide wasn't tried, and lists where to ask", () => {
    const out = render(t);
    expect(out).toContain('aria-label="has a known blocker"');
    expect(out).toContain("Nobody tried these steps");
    expect(out).toContain("If you need to ask Google");
    expect(out).toContain("How we know this");
    expect(out).toContain("Time is our estimate");
  });

  it("a tested guide says it was done in the console and links to the verification", () => {
    const out = render(g);
    expect(out).toContain("The setup steps were done end to end");
    expect(out).toContain("docs/verification.md");
  });

  it("the diagram names both directions in its corner, for tested and generated guides alike", () => {
    const generated = toTimeline(Guide.parse(JSON.parse(readFileSync("data/samples/github.json", "utf8"))))!;
    for (const guide of [g, generated]) {
      const out = render(guide);
      expect(out).toContain("Stage →");
      expect(out).toContain("Who ↓");
    }
  });
});

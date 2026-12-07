import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { toTimeline } from "@/lib/agent/to-timeline";
import {
  askProviderDraft,
  basisKind,
  contactFor,
  officialPages,
  stepDocLinks,
  TAG_KEY,
  tagCounts,
  timeBasisCounts,
} from "@/lib/lab/evidence";
import { loadLabGuide, labSlugs } from "@/lib/lab/load";
import { renderLabMarkdown } from "@/lib/lab/markdown";
import { defaultAnswers } from "@/lib/lab/path";
import { defaultInputs, fillValues } from "@/lib/lab/templates";
import { Guide } from "@/lib/schema/guide";

const sample = (slug: string) => Guide.parse(JSON.parse(readFileSync(`data/samples/${slug}.json`, "utf8")));
const stepsOf = (g: { phases: { steps: unknown[] }[] }) => g.phases.flatMap((p) => p.steps);

describe("How we know this: tags, pages, times", () => {
  it("the tag key explains every tag a claim can carry", () => {
    expect(TAG_KEY.map((t) => t.tag).sort()).toEqual(["?", "I", "R", "S", "T", "T-probe"].sort());
  });

  for (const slug of labSlugs())
    it(`${slug}: counts add up, official pages are listed once, every time basis is classified with a reason`, () => {
      const g = loadLabGuide(slug)!;
      const c = tagCounts(g);
      expect(Object.values(c.byTag).reduce((a, b) => a + b, 0)).toBe(c.total);
      const pages = officialPages(g);
      expect(pages.length).toBeGreaterThan(0);
      expect(new Set(pages.map((p) => p.url)).size).toBe(pages.length);
      const t = timeBasisCounts(g);
      expect(t.measured + t.source + t.estimate).toBe(stepsOf(g).length);
      expect(t.measured).toBeGreaterThan(0); // tested guides have timed steps
      // No bare "Estimate.": every estimate says what it rests on.
      for (const p of g.phases) for (const s of p.steps) expect(s.time.basis).not.toMatch(/^Estimate\.?$/);
    });

  it("classifies bases: measured, estimate (also mixed), from the source", () => {
    expect(basisKind("Measured in the hands-on run with an agent driving: 47 s (LG8).")).toBe("measured");
    expect(basisKind("Estimate: a decision, no console work.")).toBe("estimate");
    expect(basisKind("Work: estimate. Wait: Notion says to expect a reply in 5–10 business days.")).toBe("estimate");
    expect(basisKind("From the source: Google says up to 10 days.")).toBe("source");
  });
});

describe("Links on steps", () => {
  it("every tested step links to the provider, except a step with no provider page", () => {
    const missing: string[] = [];
    for (const slug of labSlugs())
      for (const p of loadLabGuide(slug)!.phases)
        for (const s of p.steps)
          if (!s.links.length && !s.actions.some((a) => a.url) && !stepDocLinks(s).length)
            missing.push(`${slug}/${s.id}`);
    expect(missing).toEqual(["gmail/pilots"]);
  });

  it("docs links come from the step's official claims, at most two, never repeating a step link", () => {
    for (const slug of labSlugs())
      for (const p of loadLabGuide(slug)!.phases)
        for (const s of p.steps) {
          const docs = stepDocLinks(s);
          expect(docs.length).toBeLessThanOrEqual(2);
          const official = new Set(
            s.claims.filter((c) => c.tag === "S").flatMap((c) => c.sources.map((x) => x.url.split("#")[0])),
          );
          for (const d of docs) expect(official.has(d.url.split("#")[0])).toBe(true);
          for (const d of docs) expect(s.links.map((l) => l.url)).not.toContain(d.url);
        }
  });
});

describe("If you need to ask the provider", () => {
  it("tested guides carry checked contact channels", () => {
    for (const slug of labSlugs()) expect(loadLabGuide(slug)!.contact?.channels.length).toBeGreaterThan(0);
  });

  it("a generated guide derives channels from its own sources, ending with the provider's docs site", () => {
    const t = toTimeline(sample("github"))!;
    expect(t.contact).toBeUndefined();
    const c = contactFor(t);
    expect(c.channels.length).toBeGreaterThan(0);
    const cited = new Set(
      stepsOf(t).flatMap((s) =>
        (s as { claims: { sources: { url: string }[] }[] }).claims.flatMap((x) =>
          x.sources.map((y) => new URL(y.url).host),
        ),
      ),
    );
    for (const ch of c.channels) expect(cited.has(new URL(ch.url).host)).toBe(true);
  });

  it("the draft question is filled with the reader's details and never asks for the secret", () => {
    const g = loadLabGuide("gmail")!;
    const answers = defaultAnswers(g);
    const d = askProviderDraft(g, fillValues(g, defaultInputs(g), answers));
    expect(d.body).toContain(defaultInputs(g).appName);
    expect(d.body).toContain(defaultInputs(g).redirectUri);
    expect(d.body).toMatch(/never send the client secret/);
    expect(d.body).not.toMatch(/\{\{/);
  });
});

describe("Blockers in generated guides", () => {
  it("every known problem from the guide's blockers section is marked a blocker", () => {
    const t = toTimeline(sample("gmail"))!;
    const pitfalls = t.phases.flatMap((p) => p.steps.flatMap((s) => s.pitfalls));
    expect(pitfalls.length).toBeGreaterThan(0);
    for (const x of pitfalls) expect(x.blocker).toBe(true);
  });
});

describe("Markdown", () => {
  it("carries the time basis, links, the contact section, the tag key and the pages used", () => {
    const g = loadLabGuide("github")!;
    const md = renderLabMarkdown(g, defaultAnswers(g), defaultInputs(g));
    expect(md).toMatch(/Time: (measured in our run|from the source|our estimate)\./);
    expect(md).toContain("https://github.com/settings/developers");
    expect(md).toContain("## If you need to ask GitHub");
    expect(md).toContain("## How we know this");
    expect(md).toContain("[S] Official");
    expect(md).toContain("GitHub's pages this guide uses:");
  });

  it("the agent runbook stays lean: no contact or evidence sections", () => {
    const g = loadLabGuide("github")!;
    const md = renderLabMarkdown(g, defaultAnswers(g), defaultInputs(g), { runbook: true });
    expect(md).not.toContain("## How we know this");
    expect(md).not.toContain("## If you need to ask");
  });
});

describe("Not tried by us", () => {
  it("tested guides mark the launch and review steps the run didn't do, each with a reason", () => {
    const marked = Object.fromEntries(
      labSlugs().map((slug) => [
        slug,
        loadLabGuide(slug)!
          .phases.flatMap((p) => p.steps)
          .filter((s) => s.notTried)
          .map((s) => s.id),
      ]),
    );
    expect(marked.github).toEqual(["org-approval", "listing"]);
    expect(marked.notion).toEqual(["listing"]);
    expect(marked.gmail).toContain("review");
    expect(marked.shopify).toContain("review");
    // A step with a tested fact or a measured time was tried.
    for (const slug of labSlugs())
      for (const s of loadLabGuide(slug)!.phases.flatMap((p) => p.steps))
        if (s.notTried) {
          expect(s.claims.some((c) => c.tag === "T")).toBe(false);
          expect(basisKind(s.time.basis)).not.toBe("measured");
        }
  });

  it("the Markdown says so on the step", () => {
    const g = loadLabGuide("github")!;
    const md = renderLabMarkdown(g, { ...defaultAnswers(g), marketplace: ["yes"] }, defaultInputs(g));
    expect(md).toMatch(/Not tried by us: We never submit Marketplace listings/);
  });
});

describe("Docs links open at the sentence", () => {
  it("each step's docs link carries the quote, and the page link highlights it", async () => {
    const { quoteLink } = await import("@/lib/text-fragment");
    let n = 0;
    for (const slug of labSlugs())
      for (const s of loadLabGuide(slug)!.phases.flatMap((p) => p.steps))
        for (const d of stepDocLinks(s)) {
          n++;
          expect(d.quote.length).toBeGreaterThan(0);
          if (d.quote.length >= 12) expect(quoteLink(d.url, d.quote)).toContain("#:~:text=");
        }
    expect(n).toBeGreaterThan(20);
  });
});

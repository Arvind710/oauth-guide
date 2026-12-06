import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ClaimText } from "@/components/guide/claim-text";
import { GuideView } from "@/components/guide/guide-view";
import { VerdictCard } from "@/components/guide/verdict-card";
import { fileGuides } from "@/lib/guides";
import { TAG_LABEL } from "@/lib/render/labels";
import { collectClaims } from "@/lib/rules/claims";
import { claim, p1Guide, p3Guide } from "../fixtures/guides";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined }) }));

const html = (el: React.ReactElement) => renderToStaticMarkup(el);

describe("ClaimText", () => {
  it("always shows the tag, with an accessible label", () => {
    const out = html(<ClaimText claim={claim("c1", "Review takes 4 to 6 weeks.", { tag: "R" })} />);
    expect(out).toContain('id="claim-c1"');
    expect(out).toContain(`title="${TAG_LABEL.R}"`);
    expect(out).toContain(`Evidence: ${TAG_LABEL.R}`);
  });

  it("lists sources with their quote and opens links safely", () => {
    const c = claim("c2", "Text.", {
      sources: [
        { url: "https://docs.example.com/a", title: "Doc A", retrievedAt: "2026-12-05", quote: "Exact words." },
      ],
    });
    const out = html(<ClaimText claim={c} />);
    expect(out).toContain("1 source");
    expect(out).toContain('href="https://docs.example.com/a#:~:text=Exact%20words.&amp;text=Exact%20words."');
    expect(out).toContain('rel="noopener noreferrer"');
    expect(out).toContain("Exact words.");
  });

  it.each([
    ["unknown", "not checked"],
    ["downgraded", "downgraded"],
    ["corrected", "corrected"],
  ] as const)("shows the %s check status", (status, label) => {
    const c = claim("c3", "Text.", { check: { status, note: "why" } });
    expect(html(<ClaimText claim={c} />)).toContain(`(${label}: why)`);
  });

  it("shows nothing extra for a confirmed claim", () => {
    const out = html(<ClaimText claim={claim("c4", "Text.", { check: { status: "confirmed" } })} />);
    expect(out).not.toMatch(/not checked|downgraded|corrected/);
  });

  it("escapes untrusted text", () => {
    const out = html(<ClaimText claim={claim("c5", "<script>alert(1)</script>")} />);
    expect(out).not.toContain("<script>");
  });
});

describe("VerdictCard", () => {
  const g = p3Guide();
  const v = g.sections.verdict.byStage.find((s) => s.stage === "public")!;

  it("shows the stage, difficulty, reason and every claim of the stage", () => {
    const out = html(<VerdictCard verdict={v} slug={g.slug} version={g.version} />);
    expect(out).toContain("Public (any user)");
    expect(out).toContain(v.difficultyReason);
    for (const c of [v.trigger, v.reviewRequired, v.effort, v.wait.claim, v.cost.oneOff])
      expect(out).toContain(`id="claim-${c.id}"`);
    expect(out).toContain("Did this match your experience?");
  });

  it("can hide the feedback buttons", () => {
    const out = html(<VerdictCard verdict={v} slug={g.slug} version={g.version} feedback={false} />);
    expect(out).not.toContain("Did this match");
  });
});

describe("GuideView: no claim is shown without its tag", async () => {
  const guides = [
    { name: "fixture P1", guide: p1Guide() },
    { name: "fixture P3", guide: p3Guide() },
    ...(await fileGuides()).map((f) => ({ name: `sample ${f.guide.slug}`, guide: f.guide })),
  ];

  it.each(guides)("$name", ({ guide }) => {
    const out = html(
      <GuideView guide={guide} source="live" siteUrl="https://example.test" permalink={false} isLatest />,
    );
    const ids = new Set(collectClaims(guide).map((l) => l.claim.id));
    for (const id of ids) {
      const at = out.indexOf(`id="claim-${id}"`);
      expect(at, `claim ${id} rendered`).toBeGreaterThanOrEqual(0);
      const next = out.indexOf('id="claim-', at + 1);
      const own = out.slice(at, next === -1 ? undefined : next);
      expect(own, `claim ${id} has its own tag`).toMatch(/Evidence: /);
    }
  });
});

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { mergeDuplicateSteps, sameTask, toTimeline } from "@/lib/agent/to-timeline";
import { Guide } from "@/lib/schema/guide";
import { labGuideProblems, type LabGuide, type LabStep } from "@/lib/schema/guide-v2";

const base = (): LabGuide => {
  const g = Guide.parse(JSON.parse(readFileSync(path.join(process.cwd(), "data", "samples", "github.json"), "utf8")));
  return toTimeline(g)!;
};
const claim = (id: string, url: string) => ({
  id,
  text: `claim ${id}`,
  tag: "S" as const,
  sources: [{ url, title: "Docs", retrievedAt: "2026-12-09", quote: "q" }],
  lastChecked: "2026-12-09",
  check: { status: "confirmed" as const },
});
const step = (id: string, title: string, url: string, extra: Partial<LabStep> = {}): LabStep => ({
  ...base().phases[0].steps[0],
  id,
  title,
  claims: [claim(`c-${id}`, url)],
  pitfalls: [],
  links: [],
  ...extra,
});
const DOCS = "https://developers.hubspot.com/docs/apps/legacy-apps/public-apps/overview.md";

describe("duplicate steps in generated guides (HubSpot, 2026-12-09)", () => {
  it("merges the same task cited from the same page into the earliest step", () => {
    const t = base();
    const first = step("verify-dns", "Verify your company domain with a DNS TXT record", DOCS + "#:~:text=Company");
    const second = step("verify", "Verify your company domain", DOCS);
    const late = step("verify-launch", "Verify your company domain", DOCS, {
      time: { activeMin: [10, 20], waitDays: [0, 2], basis: "DNS can take up to 48 hours." },
      pitfalls: [{ what: "Not-verified banner", fix: "Verify the domain", claimIds: [], blocker: true }],
    });
    t.phases = [
      { id: "start-now", kind: "parallel", title: "Start these now", summary: "s", steps: [first, second] },
      ...t.phases,
      { id: "launch-x", kind: "launch", title: "Launch", summary: "s", steps: [late] },
    ];
    const m = mergeDuplicateSteps(t);
    const all = m.phases.flatMap((p) => p.steps);
    expect(all.filter((s) => /verify your company domain/i.test(s.title)).map((s) => s.id)).toEqual(["verify-dns"]);
    const kept = all.find((s) => s.id === "verify-dns")!;
    expect(kept.claims.map((c) => c.id)).toEqual(["c-verify-dns", "c-verify", "c-verify-launch"]);
    expect(kept.pitfalls).toHaveLength(1);
    expect(kept.time.waitDays).toEqual(late.time.waitDays ?? first.time.waitDays);
    expect(m.phases.some((p) => p.id === "launch-x")).toBe(false);
    expect(labGuideProblems(m)).toEqual([]);
  });

  it("keeps steps that only look alike, or cite different pages", () => {
    expect(
      sameTask(step("a", "Create the app", DOCS), step("b", "Create the app listing", "https://example.com/listing")),
    ).toBe(false);
    expect(
      sameTask(step("a", "Submit a marketplace listing", DOCS), step("b", "Submit listing for review", DOCS)),
    ).toBe(false);
    expect(sameTask(step("a", "Verify domain", DOCS), step("b", "Prepare listing", DOCS))).toBe(false);
    expect(
      sameTask(
        step("a", "Get organization owner approval", DOCS),
        step("b", "Prepare for organization owner approval", DOCS),
      ),
    ).toBe(false);
    const t = base();
    expect(mergeDuplicateSteps(t)).toBe(t);
  });

  it("keeps a recurring step after launch apart, and carries over new instructions", () => {
    const t = base();
    const book = step("book", "Book the security assessment for restricted scopes", DOCS, {
      actions: [{ do: "Book an assessor" }],
    });
    const again = step("again", "Repeat the security assessment for restricted scopes", DOCS);
    const more = step("more", "Book the security assessment for restricted scopes", DOCS, {
      actions: [{ do: "Book an assessor" }, { do: "Send the scope list to the assessor" }],
    });
    t.phases = [
      { id: "p", kind: "parallel", title: "P", summary: "s", steps: [book] },
      ...t.phases,
      { id: "l", kind: "launch", title: "L", summary: "s", steps: [more] },
      { id: "o", kind: "ongoing", title: "O", summary: "s", steps: [again] },
    ];
    const m = mergeDuplicateSteps(t);
    const all = m.phases.flatMap((p) => p.steps);
    expect(all.map((s) => s.id)).toEqual(expect.arrayContaining(["book", "again"]));
    expect(all.some((s) => s.id === "more")).toBe(false);
    expect(all.find((s) => s.id === "book")!.actions.map((a) => a.do)).toEqual([
      "Book an assessor",
      "Send the scope list to the assessor",
    ]);
  });

  it("shows the merged step whenever either step would", () => {
    const t = base();
    const q = t.questions[0];
    const v = q.options.map((o) => o.value);
    const a = step("x1", "Verify your company domain", DOCS, { when: { [q.id]: [v[0]] } });
    const b = step("x2", "Verify your company domain", DOCS, { when: { [q.id]: [v[1] ?? v[0]] } });
    const c = step("x3", "Verify your company domain", DOCS);
    t.phases = [{ id: "p", kind: "parallel", title: "P", summary: "s", steps: [a, b] }, ...t.phases];
    expect(mergeDuplicateSteps(t).phases[0].steps[0].when).toEqual({ [q.id]: [...new Set([v[0], v[1] ?? v[0]])] });
    t.phases[0].steps = [a, c];
    expect(mergeDuplicateSteps(t).phases[0].steps[0].when).toBeUndefined();
  });
});

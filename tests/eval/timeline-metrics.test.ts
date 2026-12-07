import { describe, expect, it } from "vitest";
import { goldCompare, timelineMetrics } from "@/lib/eval/timeline-metrics";
import { labSlugs, loadLabGuide } from "@/lib/lab/load";

describe("timeline metrics (eval.md §12)", () => {
  it("a tested guide compared with itself scores full marks", () => {
    for (const slug of labSlugs()) {
      const g = loadLabGuide(slug)!;
      const c = goldCompare(g, g);
      expect(c.coverage, slug).toBe(100);
      expect(c.ownerAgreement, slug).toBe(100);
      expect(c.timeInRange, slug).toBe(100);
      expect(c.blockers.found, slug).toBe(c.blockers.of);
    }
  });

  it("tested guides sit in the range the agent is aiming for", () => {
    for (const slug of labSlugs()) {
      const m = timelineMetrics(loadLabGuide(slug)!);
      expect(m.agentShare + m.doneForYouShare, slug).toBeGreaterThanOrEqual(30);
      expect(m.timeBasis.source, slug).toBeGreaterThan(0);
    }
  });

  it("a guide missing steps covers less, and a different owner is counted", () => {
    const g = loadLabGuide("github")!;
    const fewer = { ...g, phases: g.phases.slice(0, 2) };
    expect(goldCompare(fewer, g).coverage).toBeLessThan(100);
    const moved = {
      ...g,
      phases: g.phases.map((p) => ({ ...p, steps: p.steps.map((s) => ({ ...s, owner: "you-only" as const })) })),
    };
    expect(goldCompare(moved, g).ownerAgreement).toBeLessThan(100);
  });
});

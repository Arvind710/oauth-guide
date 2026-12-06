import { describe, expect, it } from "vitest";
import { loadLabGuide } from "@/lib/lab/load";
import { defaultAnswers, stepsFor } from "@/lib/lab/path";
import { schedule } from "@/lib/lab/schedule";

const phase = (id: string, kind: "core" | "parallel" | "launch" | "ongoing", min: number, wait = 0) => ({
  id,
  title: id,
  kind,
  steps: [
    { id: `${id}-s`, time: { activeMin: [min / 2, min] as const, ...(wait ? { waitDays: [0, wait] as const } : {}) } },
  ],
});

describe("phase chart schedule", () => {
  it("runs core and launch phases in order, a start-now phase from day 0, and upkeep after", () => {
    const s = schedule([
      phase("decide", "core", 60),
      phase("slow", "parallel", 360, 2),
      phase("setup", "core", 360),
      phase("live", "launch", 360, 14),
      phase("run", "ongoing", 120),
    ]);
    const at = Object.fromEntries(s.rows.map((r) => [r.id, r]));
    expect(at.slow.start).toBe(0);
    expect(at.slow.alongside).toEqual([1, 4]);
    expect(at.setup.start).toBeCloseTo(60 / 360);
    expect(at.live.start).toBeCloseTo(60 / 360 + 1);
    expect(s.end).toBeCloseTo(60 / 360 + 1 + 1 + 14);
    expect(at.run.start).toBe(s.end);
    expect(s.axis).toBeGreaterThan(s.end);
    expect(s.unit).toBe("day");
    expect(s.ticks[0].label).toBe("Start");
    expect(s.ticks.length).toBeLessThanOrEqual(7);
    expect(s.ticks.length).toBeGreaterThan(1);
  });

  it("uses weeks for long reviews and hours for short paths", () => {
    expect(schedule([phase("a", "core", 60), phase("b", "launch", 60, 70)]).unit).toBe("week");
    expect(schedule([phase("a", "core", 120)]).unit).toBe("hour");
    const short = schedule([phase("a", "core", 35)]);
    expect(short.unit).toBe("minute");
    expect(short.ticks.map((t) => t.label)).toContain("10 min");
  });

  it("lays out every library path", () => {
    for (const slug of ["gmail", "github", "notion", "shopify"]) {
      const g = loadLabGuide(slug)!;
      const s = schedule(stepsFor(g, defaultAnswers(g)));
      expect(s.rows.length, slug).toBeGreaterThan(0);
      for (const r of s.rows)
        if (r.kind === "ongoing") expect(r.start, `${slug}/${r.id}`).toBe(s.end);
        else expect(r.start + r.work + r.waiting, `${slug}/${r.id}`).toBeLessThanOrEqual(s.end + 1e-9);
    }
  });
});

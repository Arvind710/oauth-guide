import { describe, expect, it } from "vitest";
import { runLabTool, searchGuide } from "@/lib/lab/copilot";
import { defaultAnswers, stepsFor } from "@/lib/lab/path";
import { loadLabGuide } from "@/lib/lab/load";

const g = loadLabGuide("gmail")!;

describe("search_guide (plan 4)", () => {
  it("finds steps off the developer's path and says so", () => {
    const choice = { ...defaultAnswers(g), audience: ["testers"] };
    const onPath = new Set(stepsFor(g, choice).flatMap((p) => p.steps.map((s) => s.id)));
    const hits = searchGuide(g, "how long does Google's verification review take", onPath);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.some((h) => !h.onPath)).toBe(true);
  });

  it("returns claim IDs the copilot can cite", async () => {
    const r = await runLabTool("search_guide", { query: "security assessment restricted scopes" }, g, {
      choice: defaultAnswers(g),
      inputs: { appName: "x" } as never,
    });
    expect(r.result).toMatch(/\{[a-z0-9.-]+\} \[(T|S|R|I|\?|T-probe)\]/i);
  });

  it("nothing for an unrelated query", () => {
    expect(searchGuide(g, "pizza toppings recipe", new Set())).toEqual([]);
  });
});

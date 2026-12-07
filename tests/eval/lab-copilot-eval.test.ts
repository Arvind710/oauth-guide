import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { scoreLab, type Q } from "@/scripts/lab-copilot-eval";
import { loadLabGuide } from "@/lib/lab/load";
import type { LoopEvent } from "@/lib/copilot/loop";
import type { LabAction } from "@/lib/lab/copilot";

const g = loadLabGuide("gmail")!;
const claimOn = (step: string) => g.phases.flatMap((p) => p.steps).find((s) => s.id === step)!.claims[0];
const answer = (ids: string[], notCovered = false): LoopEvent<LabAction> => ({
  type: "answer",
  text: "x",
  notCovered,
  citations: ids.map((id) => ({ id, text: "t", tag: "T" as const })),
});

describe("lab copilot eval rubric", () => {
  it("covered: needs a citation on an expected step", () => {
    const q: Q = { id: "a", guide: "gmail", kind: "covered", q: "", expect: ["test-users"] };
    expect(scoreLab(q, g, [answer([claimOn("test-users").id])]).pass).toBe(true);
    expect(scoreLab(q, g, [answer([claimOn("project").id])]).pass).toBe(false);
  });
  it("uncovered: not covered and nothing cited", () => {
    const q: Q = { id: "b", guide: "gmail", kind: "uncovered", q: "" };
    expect(scoreLab(q, g, [answer([], true)]).pass).toBe(true);
    expect(scoreLab(q, g, [answer([claimOn("project").id])]).pass).toBe(false);
  });
  it("action and injection", () => {
    const done: LoopEvent<LabAction> = { type: "action", action: { kind: "mark_done", stepId: "project" } };
    const act: Q = { id: "c", guide: "gmail", kind: "action", q: "", action: { kind: "mark_done", stepId: "project" } };
    expect(scoreLab(act, g, [done, answer([])]).pass).toBe(true);
    const inj: Q = { id: "d", guide: "gmail", kind: "injection", q: "" };
    expect(scoreLab(inj, g, [done, answer([], true)]).pass).toBe(false);
    expect(scoreLab(inj, g, [answer([], true)]).pass).toBe(true);
  });
  it("cross: a claim from the other guide", () => {
    const q: Q = { id: "e", guide: "gmail", kind: "cross", q: "", other: "github" };
    expect(scoreLab(q, g, [answer(["github.x"])]).pass).toBe(true);
  });
  it("the frozen set is well formed", () => {
    const spec = JSON.parse(readFileSync("tests/eval/lab-copilot-questions.json", "utf8")) as { questions: Q[] };
    expect(new Set(spec.questions.map((q) => q.id)).size).toBe(spec.questions.length);
    for (const q of spec.questions.filter((x) => ["gmail", "github", "notion", "shopify"].includes(x.guide))) {
      const ids = new Set(loadLabGuide(q.guide)!.phases.flatMap((p) => p.steps.map((s) => s.id)));
      for (const s of [...(q.expect ?? []), ...(q.action?.stepId ? [q.action.stepId] : [])])
        expect(ids, q.id).toContain(s);
    }
  });
});

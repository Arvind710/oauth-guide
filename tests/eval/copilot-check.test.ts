import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { JOURNEY_STATES } from "@/lib/schema/guide";
import type { CopilotEvent } from "@/lib/copilot/loop";
import { score } from "../../scripts/copilot-check";

const spec = JSON.parse(readFileSync("tests/eval/copilot-questions.json", "utf8"));
const gmail = readFileSync("data/library/gmail.json", "utf8");

describe("copilot grounding check (eval.md §5)", () => {
  it("has 8 covered, 4 uncovered and 3 stage questions with valid expectations", () => {
    const kinds = spec.questions.map((q: { kind: string }) => q.kind);
    expect(kinds.filter((k: string) => k === "covered")).toHaveLength(8);
    expect(kinds.filter((k: string) => k === "uncovered")).toHaveLength(4);
    expect(kinds.filter((k: string) => k === "stage")).toHaveLength(3);
    for (const q of spec.questions) {
      for (const id of q.expectClaims ?? []) expect(gmail).toContain(`"id": "${id}"`);
      for (const s of q.expectStates ?? []) expect(JOURNEY_STATES).toContain(s);
    }
  });

  it("scores answers by the rubric", () => {
    const [covered, , , , , , , , uncovered, , , , stage] = spec.questions;
    const answer = (citations: string[], notCovered = false, offerResearch?: string) => ({
      type: "answer" as const,
      text: "…",
      citations: citations.map((id) => ({ id, text: "", tag: "S" as const })),
      notCovered,
      offerResearch,
    });
    expect(score(covered, [answer(["v-testing-review"])]).pass).toBe(true);
    expect(score(covered, [answer(["s-see-brand"])]).pass).toBe(false);
    expect(score(uncovered, [answer([], true, uncovered.q)]).pass).toBe(true);
    expect(score(uncovered, [answer([], false)]).pass).toBe(false);
    const set = (at: string) =>
      ({ type: "action", action: { kind: "set_state", state: { at, done: [] } } }) as CopilotEvent;
    expect(score(stage, [set("S8"), answer([])]).pass).toBe(true);
    expect(score(stage, [set("S5"), answer([])]).pass).toBe(false);
  });
});

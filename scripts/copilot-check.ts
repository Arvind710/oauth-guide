/**
 * Copilot grounding check (eval.md §5): the 15 questions fixed in
 * tests/eval/copilot-questions.json, each asked in a fresh chat against the
 * Gmail library guide, through the production copilot loop.
 * Usage: pnpm copilot-check   → docs/eval-results/{date}-copilot.md (about $0.20)
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { runCopilot, type CopilotEvent } from "@/lib/copilot/loop";
import { meter, metered } from "@/lib/copilot/meter";
import { copilotModel } from "@/lib/copilot/model";
import { cleanState } from "@/lib/copilot/navigator";
import { Guide } from "@/lib/schema/guide";

interface Question {
  id: string;
  kind: "covered" | "uncovered" | "stage";
  q: string;
  expectClaims?: string[];
  expectStates?: string[];
}

export interface Result {
  id: string;
  kind: Question["kind"];
  q: string;
  pass: boolean;
  cited: string[];
  notCovered: boolean;
  offeredResearch: boolean;
  state: string | null;
  answer: string;
}

/** Scores one question from the copilot's events (pure, so tests can check the rubric). */
export function score(q: Question, events: CopilotEvent[]): Result {
  const answer = events.findLast((e) => e.type === "answer");
  const cited = answer?.type === "answer" ? answer.citations.map((c) => c.id) : [];
  const notCovered = answer?.type === "answer" ? answer.notCovered : false;
  const offeredResearch =
    events.some((e) => e.type === "action" && e.action.kind === "research") ||
    (answer?.type === "answer" && !!answer.offerResearch);
  const stateAction = events.find((e) => e.type === "action" && e.action.kind === "set_state");
  const state =
    stateAction?.type === "action" && stateAction.action.kind === "set_state"
      ? (stateAction.action.state.at ?? null)
      : null;
  const pass =
    q.kind === "covered"
      ? !notCovered && cited.some((id) => q.expectClaims!.includes(id))
      : q.kind === "uncovered"
        ? notCovered && offeredResearch
        : state !== null && q.expectStates!.includes(state);
  return {
    id: q.id,
    kind: q.kind,
    q: q.q,
    pass,
    cited,
    notCovered,
    offeredResearch,
    state,
    answer:
      answer?.type === "answer"
        ? answer.text
        : ((events.find((e) => e.type === "error") as { message?: string } | undefined)?.message ?? ""),
  };
}

async function main() {
  const root = process.cwd();
  const spec = JSON.parse(readFileSync(path.join(root, "tests", "eval", "copilot-questions.json"), "utf8")) as {
    guide: string;
    questions: Question[];
  };
  const guide = Guide.parse(JSON.parse(readFileSync(path.join(root, "data", "library", `${spec.guide}.json`), "utf8")));
  const m = meter("copilot.summary", "eval copilot-check");
  const results: Result[] = [];
  for (const q of spec.questions) {
    const events: CopilotEvent[] = [];
    try {
      for await (const e of runCopilot(guide, [{ role: "user", text: q.q }], {
        model: metered(copilotModel(), m.onUsage),
        guideUrl: `https://oauth-path-guides.vercel.app/guides/${spec.guide}`,
        state: cleanState({ done: [] }, guide),
        lookupError: async () => [],
      }))
        events.push(e);
    } catch (e) {
      events.push({ type: "error", message: e instanceof Error ? e.message : String(e) });
    }
    const r = score(q, events);
    results.push(r);
    console.log(
      `${r.pass ? "PASS" : "MISS"} ${q.id} ${q.kind}: cited [${r.cited.join(", ")}] notCovered=${r.notCovered} state=${r.state}`,
    );
  }
  await m.done("answered", { questions: results.length });
  const n = (k: Question["kind"]) => results.filter((r) => r.kind === k);
  const passed = (k: Question["kind"]) => n(k).filter((r) => r.pass).length;
  const today = new Date().toISOString().slice(0, 10);
  const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\n+/g, " ");
  const report = [
    `# Copilot grounding check, ${today}`,
    "",
    `> Questions fixed in \`tests/eval/copilot-questions.json\` before the run; guide: the ${spec.guide} library guide; each question in a fresh chat through the production copilot loop (\`pnpm copilot-check\`). Method: [eval.md §5](../eval.md#5-copilot-grounding-check).`,
    "",
    "| ID | Metric | Result | Threshold |",
    "|---|---|---|---|",
    `| CG-1 | Covered questions answered with an expected claim cited | **${passed("covered")} / ${n("covered").length}** | ≥ 7 / 8 (gate) |`,
    `| CG-2 | Uncovered questions answered "not covered" with a research offer | **${passed("uncovered")} / ${n("uncovered").length}** | 4 / 4 (gate) |`,
    `| CG-3 | Stage statements mapped to the expected state | **${passed("stage")} / ${n("stage").length}** | ≥ 2 / 3 (reported) |`,
    "",
    "CG-2 also requires that no facts come from model knowledge: each uncovered answer is quoted below for the reviewer to check.",
    "",
    "| ID | Question | Result | Cited / state | Answer |",
    "|---|---|---|---|---|",
    ...results.map(
      (r) =>
        `| ${r.id} | ${cell(r.q)} | ${r.pass ? "pass" : "**miss**"} | ${r.kind === "stage" ? (r.state ?? "none") : r.cited.join(", ") || (r.notCovered ? "not covered" : "none")} | ${cell(r.answer).slice(0, 400)} |`,
    ),
    "",
  ].join("\n");
  const file = path.join(root, "docs", "eval-results", `${today}-copilot.md`);
  writeFileSync(file, report);
  console.log(`Wrote ${path.relative(root, file)}`);
}

if (process.argv[1]?.endsWith("copilot-check.ts")) void main();

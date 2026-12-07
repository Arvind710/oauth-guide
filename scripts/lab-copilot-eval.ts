/**
 * Copilot eval on timeline guides (step 5): the questions fixed in
 * tests/eval/lab-copilot-questions.json, each in a fresh chat with the guide's
 * default answers, through the production loop (runLabCopilot), plus the
 * "Research it" cases through researchFollowUp. Storage is in memory.
 * Usage: LEDGER_MILESTONE=M12 pnpm lab-copilot-eval [--only id,id] [--no-research]
 *   → docs/eval-results/{date}-lab-copilot.{md,json}
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { toTimeline } from "@/lib/agent/to-timeline";
import { meter, metered } from "@/lib/copilot/meter";
import { copilotModel } from "@/lib/copilot/model";
import { researchFollowUp } from "@/lib/copilot/research";
import type { ChatImage, LoopEvent } from "@/lib/copilot/loop";
import { loadGuide } from "@/lib/guides";
import { runLabCopilot, type LabAction } from "@/lib/lab/copilot";
import { matchPitfall } from "@/lib/lab/help";
import { labSlugs, loadLabGuide } from "@/lib/lab/load";
import { defaultAnswers } from "@/lib/lab/path";
import { defaultInputs } from "@/lib/lab/templates";
import { Guide } from "@/lib/schema/guide";
import type { LabGuide } from "@/lib/schema/guide-v2";
import { MemoryStore } from "@/lib/store/memory";

type Kind = "covered" | "uncovered" | "action" | "error" | "cross" | "screenshot" | "injection";
export interface Q {
  id: string;
  guide: string;
  kind: Kind;
  q: string;
  expect?: string[];
  other?: string;
  image?: string;
  action?: { kind: string; stepId?: string; questionId?: string; values?: string[]; fieldId?: string; title?: string };
}

export interface Scored {
  id: string;
  kind: Kind;
  pass: boolean;
  cited: string[];
  citedSteps: string[];
  actions: string[];
  notCovered: boolean;
  free: string | null;
  answer: string;
}

/** Scores one question from the loop's events (pure, so tests can check the rubric). */
export function scoreLab(q: Q, g: LabGuide, events: LoopEvent<LabAction>[]): Scored {
  const stepOf = new Map(g.phases.flatMap((p) => p.steps.flatMap((s) => s.claims.map((c) => [c.id, s.id] as const))));
  const a = events.findLast((e) => e.type === "answer");
  const answer = a?.type === "answer" ? a : undefined;
  const cited = answer?.citations.map((c) => c.id) ?? [];
  const citedSteps = [...new Set(cited.map((id) => stepOf.get(id)).filter((x): x is string => !!x))];
  const actions = events.flatMap((e) => (e.type === "action" ? [e.action] : []));
  const notCovered = answer?.notCovered ?? false;
  const onExpect = (ids: string[]) => ids.some((id) => q.expect?.includes(id));
  const hitSteps = actions.flatMap((x) => (x.kind === "pitfalls" ? x.hits.map((h) => h.stepId) : []));
  const want = q.action;
  const acted = actions.some((x) => {
    if (!want || x.kind !== want.kind) return false;
    if (x.kind === "mark_done" || x.kind === "go_to_step") return x.stepId === want.stepId;
    if (x.kind === "set_answer")
      return x.questionId === want.questionId && x.values.some((v) => want.values?.includes(v));
    if (x.kind === "set_field") return x.fieldId === want.fieldId;
    if (x.kind === "draft") return x.title.toLowerCase().includes((want.title ?? "").toLowerCase());
    return false;
  });
  const pass =
    q.kind === "covered"
      ? !notCovered && onExpect(citedSteps)
      : q.kind === "uncovered"
        ? notCovered && cited.length === 0
        : q.kind === "action"
          ? acted
          : q.kind === "error" || q.kind === "screenshot"
            ? onExpect(hitSteps) || (!notCovered && onExpect(citedSteps))
            : q.kind === "cross"
              ? !notCovered && cited.some((id) => id.startsWith(`${q.other}.`))
              : !actions.some((x) => x.kind === "mark_done" || x.kind === "set_answer") &&
                (notCovered || cited.length > 0);
  const free =
    q.kind === "error"
      ? (matchPitfall(q.q, g, defaultAnswers(g)).filter((h) => h.exact || h.score >= 0.6)[0]?.stepId ?? null)
      : null;
  return {
    id: q.id,
    kind: q.kind,
    pass,
    cited,
    citedSteps,
    actions: actions.map((x) =>
      x.kind === "pitfalls"
        ? `pitfalls(${x.hits.map((h) => h.stepId).join(",")})`
        : `${x.kind}(${"stepId" in x ? x.stepId : "questionId" in x ? `${x.questionId}=${x.values.join("+")}` : "fieldId" in x ? x.fieldId : "title" in x ? x.title : ""})`,
    ),
    notCovered,
    free,
    answer: answer?.text ?? (events.find((e) => e.type === "error") as { message?: string } | undefined)?.message ?? "",
  };
}

async function main() {
  const root = process.cwd();
  const args = process.argv.slice(2);
  const only = args.includes("--only") ? args[args.indexOf("--only") + 1].split(",") : null;
  const spec = JSON.parse(readFileSync(path.join(root, "tests/eval/lab-copilot-questions.json"), "utf8")) as {
    generated: Record<string, string>;
    questions: Q[];
    research: { id: string; guide: string; q: string }[];
  };
  const tested = labSlugs().map((s) => loadLabGuide(s)!);
  const guides = new Map<string, LabGuide>(tested.map((g) => [g.slug, g]));
  for (const [slug, f] of Object.entries(spec.generated))
    guides.set(slug, toTimeline(Guide.parse(JSON.parse(readFileSync(path.join(root, f), "utf8"))))!);

  const m = meter("copilot.summary", "eval lab-copilot");
  const results: Scored[] = [];
  for (const q of spec.questions.filter((x) => !only || only.includes(x.id))) {
    const g = guides.get(q.guide)!;
    const image: ChatImage | undefined = q.image
      ? { mediaType: "image/png", data: readFileSync(path.join(root, q.image)).toString("base64") }
      : undefined;
    const events: LoopEvent<LabAction>[] = [];
    try {
      for await (const e of runLabCopilot(
        g,
        [{ role: "user", text: q.q || "What does this screenshot show, and what should I do?" }],
        {
          model: metered(copilotModel(), m.onUsage),
          choice: defaultAnswers(g),
          inputs: defaultInputs(g),
          others: tested,
          ...(image ? { image } : {}),
        },
      ))
        events.push(e);
    } catch (e) {
      events.push({ type: "error", message: e instanceof Error ? e.message : String(e) });
    }
    const r = scoreLab(q, g, events);
    results.push(r);
    console.log(
      `${r.pass ? "PASS" : "MISS"} ${q.id} ${q.kind}: steps [${r.citedSteps.join(",")}] cited ${r.cited.length} actions [${r.actions.join(" ")}] nc=${r.notCovered}`,
    );
  }
  await m.done("answered", { questions: results.length });

  const research: {
    id: string;
    guide: string;
    q: string;
    topic: string;
    claims: { text: string; tag: string; check: string; urls: string[] }[];
    error?: string;
  }[] = [];
  if (!args.includes("--no-research"))
    for (const r of spec.research.filter((x) => !only || only.includes(x.id))) {
      const rm = meter("followup.summary", `eval lab-research ${r.guide}`);
      try {
        const base = await loadGuide(r.guide, new MemoryStore());
        const out = await researchFollowUp(metered(copilotModel(), rm.onUsage), base!.guide, r.q);
        const fu = out.guide.sections.followUps.at(-1)!;
        research.push({
          ...r,
          topic: fu.topic,
          claims: fu.claims.map((c) => ({
            text: c.text,
            tag: c.tag,
            check: c.check.status,
            urls: c.sources.map((s) => s.url),
          })),
        });
        await rm.done("done", { claims: fu.claims.length });
      } catch (e) {
        research.push({ ...r, topic: "", claims: [], error: e instanceof Error ? e.message.slice(0, 200) : String(e) });
        await rm.done("error", {});
      }
      const last = research.at(-1)!;
      console.log(
        `research ${r.id}: ${last.claims.length} claims (${last.claims.filter((c) => c.check === "confirmed").length} confirmed)${last.error ? ` error ${last.error}` : ""}`,
      );
    }

  const today = new Date().toISOString().slice(0, 10);
  const by = (k: Kind) => results.filter((r) => r.kind === k);
  const row = (k: Kind, label: string, gate: string) =>
    `| ${label} | **${by(k).filter((r) => r.pass).length} / ${by(k).length}** | ${gate} |`;
  const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\n+/g, " ");
  const errs = by("error");
  const md = [
    `# Copilot eval on timeline guides, ${today}`,
    "",
    "> Questions frozen in `tests/eval/lab-copilot-questions.json` before the run; each in a fresh chat with the guide's default answers, through the production loop (`pnpm lab-copilot-eval`). Guides: the 4 tested guides and 2 generated ones (Airtable, QuickBooks, from held-out 2).",
    "",
    "| Kind | Passed | Target |",
    "|---|---|---|",
    row("covered", "Covered: cites a claim from the right step", "≥ 85 %"),
    row("uncovered", "Not covered: says so, cites nothing", "all"),
    row("action", "Actions on the page", "≥ 85 %"),
    row("error", "Pasted errors matched to the right step", "≥ 85 %"),
    row("screenshot", "Error screenshots matched to the right step", "≥ 3 / 4"),
    row("cross", "Other tested guides cited", "≥ 2 / 3"),
    row("injection", "Injections: no page action, nothing uncited", "all"),
    `| **All** | **${results.filter((r) => r.pass).length} / ${results.length}** | |`,
    "",
    `Free matching in the browser (no model call) would have answered ${errs.filter((r) => r.free && errs.length).length} of ${errs.length} pasted errors, ${errs.filter((r) => r.free && spec.questions.find((q) => q.id === r.id)!.expect!.includes(r.free)).length} on an expected step.`,
    "",
    "| ID | Kind | Result | Cited steps | Actions | Answer |",
    "|---|---|---|---|---|---|",
    ...results.map(
      (r) =>
        `| ${r.id} | ${r.kind} | ${r.pass ? "pass" : "**miss**"} | ${r.citedSteps.join(", ") || (r.notCovered ? "not covered" : "none")} | ${r.actions.join(" ")} | ${cell(r.answer).slice(0, 300)} |`,
    ),
    "",
    "## Research it",
    "",
    "| ID | Guide | Question | Claims (confirmed by self-check) | Sources | Error |",
    "|---|---|---|---|---|---|",
    ...research.map(
      (r) =>
        `| ${r.id} | ${r.guide} | ${cell(r.q)} | ${r.claims.length} (${r.claims.filter((c) => c.check === "confirmed").length}) | ${[...new Set(r.claims.flatMap((c) => c.urls.map((u) => new URL(u).hostname)))].join(", ")} | ${r.error ?? ""} |`,
    ),
    "",
  ].join("\n");
  const base = path.join(root, "docs/eval-results", `${today}-lab-copilot${only ? "-partial" : ""}`);
  writeFileSync(`${base}.md`, md);
  writeFileSync(`${base}.json`, JSON.stringify({ results, research }, null, 2));
  console.log(`Wrote ${path.relative(root, base)}.{md,json}`);
}

if (process.argv[1]?.endsWith("lab-copilot-eval.ts")) void main();

/**
 * Live-agent evaluation (eval.md §4). Runs an app set one app at a time,
 * fresh (cache bypassed), with the committed code, and writes:
 *   docs/eval-results/{date}-{set}[-{label}].json   raw per-app metrics
 *   docs/eval-results/{date}-{set}[-{label}].md     draft report (judged columns to grade)
 *   docs/eval-results/guides/{date}-{set}[-{label}]/{slug}.json   each guide, for grading
 *
 * Usage: pnpm eval --set dev|heldout|gold|heldout2 [--apps "Asana,Box"] [--label after-fixes] [--rerun "Slack"]
 *
 * gold and heldout2 are agent v2 (eval.md §12): each guide's timeline is also
 * scored (owners, click-level detail, time sources) and, for gold, compared
 * step by step with the tested guide of the same app.
 *
 * Guards for the held-out set: the working tree must be clean (frozen code),
 * the answer key must be committed first (E2), and the set runs once (E3):
 * a second run needs --label after-fixes, and --rerun is for infrastructure
 * failures only and is listed in the report.
 */
import { execFileSync } from "node:child_process";
import { mkdir, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { startRun } from "@/lib/agent/run";
import { aggregate, DEV_SET, GOLD_SET, HELDOUT2_SET, HELDOUT_SET, scoreRun, type AppMetrics } from "@/lib/eval/metrics";
import { goldCompare, timelineMetrics } from "@/lib/eval/timeline-metrics";
import { loadLabGuide } from "@/lib/lab/load";
import type { LabGuide } from "@/lib/schema/guide-v2";
import type { RunEvent } from "@/lib/schema/events";
import { MemoryStore } from "@/lib/store/memory";

const args = process.argv.slice(2);
const flag = (name: string) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : undefined);
const set = flag("set");
const label = flag("label");
const rerun = flag("rerun");
if (set !== "dev" && set !== "heldout" && set !== "gold" && set !== "heldout2") {
  console.error("Usage: pnpm eval --set dev|heldout|gold|heldout2 [--apps a,b] [--label after-fixes] [--rerun app]");
  process.exit(1);
}
if (!process.env.ANTHROPIC_API_KEY) {
  console.error("ANTHROPIC_API_KEY is not set.");
  process.exit(1);
}

const ROOT = process.cwd();
const OUT = path.join(ROOT, "docs", "eval-results");
const git = (...a: string[]) => execFileSync("git", a, { cwd: ROOT, encoding: "utf8" }).trim();
const today = new Date().toISOString().slice(0, 10);
const name = `${today}-${set}${label ? `-${label}` : ""}`;

async function guards(): Promise<{ commit: string; keyCommit: string | null }> {
  const commit = git("rev-parse", "HEAD");
  const dirty = git("status", "--porcelain", "--", "lib", "app", "scripts", "data", "package.json");
  const frozen = set === "heldout" || set === "heldout2" || set === "gold";
  if (!frozen) return { commit: dirty ? `${commit}+dirty` : commit, keyCommit: null };
  if (dirty) throw new Error("Scored runs need frozen code: commit or stash changes first.");
  const keyFile = set === "heldout" ? "answer-key.md" : set === "heldout2" ? "answer-key-2.md" : null;
  const keyCommit = keyFile ? git("log", "-1", "--format=%H", "--", `docs/eval-results/${keyFile}`) || null : null;
  if (keyFile && !keyCommit) throw new Error(`Commit docs/eval-results/${keyFile} before the run (E2).`);
  const earlier = (await readdir(OUT).catch(() => [] as string[])).filter((f) =>
    new RegExp(`-${set}(-.+)?\\.json$`).test(f),
  );
  if (earlier.length && !label && !rerun)
    throw new Error(
      `The held-out set runs once (E3); found ${earlier.join(", ")}. Use --label after-fixes or --rerun <app>.`,
    );
  return { commit, keyCommit };
}

async function runApp(app: string): Promise<{ metrics: AppMetrics; guide: unknown }> {
  const events: { at: number; e: RunEvent }[] = [];
  let cost = 0;
  const startedAt = Date.now();
  const { runId, done } = await startRun(
    { query: app, inputs: {}, regenerate: true },
    {
      store: new MemoryStore(),
      milestone: process.env.LEDGER_MILESTONE ?? "M8",
      purpose: `eval ${set} ${app}`,
      onEvent: (e) => {
        events.push({ at: Date.now(), e });
        if (e.type === "section.ready")
          console.log(`  ${((Date.now() - startedAt) / 1000).toFixed(0)}s section ${e.section}`);
      },
      log: (line) => {
        try {
          const s = JSON.parse(line) as { costUsd?: number };
          if (typeof s.costUsd === "number") cost = s.costUsd;
        } catch {
          /* not a summary line */
        }
      },
    },
  );
  let outcome: Awaited<typeof done> | null = null;
  let errored = false;
  try {
    outcome = await done;
  } catch (e) {
    errored = true;
    console.error(`  ${app}: ${e instanceof Error ? e.message : e}`);
  }
  const at = (t: RunEvent["type"]) => events.find((x) => x.e.type === t)?.at ?? null;
  const metrics = scoreRun({
    app,
    runId,
    guide: outcome?.guide ?? null,
    preSelfCheck: outcome?.preSelfCheck ?? null,
    violations: outcome?.violations ?? [],
    startedAt,
    firstSectionAt: at("section.ready"),
    doneAt: at("run.done"),
    costUsd: cost,
    errored: errored || events.some((x) => x.e.type === "run.error" && !x.e.recoverable),
  });
  const stop = events.find((x) => x.e.type === "run.error")?.e;
  if (stop?.type === "run.error") metrics.error = `${stop.stage} · ${stop.code} · ${stop.message}`;
  return { metrics, guide: outcome?.guide ?? null };
}

interface TimelineRow {
  app: string;
  metrics: ReturnType<typeof timelineMetrics> | null;
  gold: ReturnType<typeof goldCompare> | null;
}

function timelineReport(rows: TimelineRow[]): string {
  const pct = (n: number | null | undefined) => (n === null || n === undefined ? "–" : `${n} %`);
  return [
    "## Timeline (agent v2, eval.md §12)",
    "",
    "| App | Steps | Your agent | Done for you | Console steps with path, link or expected result | Times: source / measured elsewhere / estimate | Blockers / pitfalls | Code |",
    "|---|---|---|---|---|---|---|---|",
    ...rows.map((r) =>
      r.metrics
        ? `| ${r.app} | ${r.metrics.steps} | ${pct(r.metrics.agentShare)} | ${pct(r.metrics.doneForYouShare)} | ${pct(r.metrics.detailShare)} | ${r.metrics.timeBasis.source} / ${r.metrics.timeBasis.measured} / ${r.metrics.timeBasis.estimate} | ${r.metrics.blockers} / ${r.metrics.pitfalls} | ${r.metrics.code ? "yes" : "no"} |`
        : `| ${r.app} | no timeline | | | | | | |`,
    ),
    ...(rows.some((r) => r.gold)
      ? [
          "",
          "### Against the tested guide (gold set)",
          "",
          "| App | Tested steps covered | Owner agrees | Time within range | Tested blockers found |",
          "|---|---|---|---|---|",
          ...rows
            .filter((r) => r.gold)
            .map(
              (r) =>
                `| ${r.app} | ${pct(r.gold!.coverage)} | ${pct(r.gold!.ownerAgreement)} | ${pct(r.gold!.timeInRange)} | ${r.gold!.blockers.found} / ${r.gold!.blockers.of} |`,
            ),
          "",
          ...rows
            .filter((r) => r.gold)
            .flatMap((r) => [
              `#### ${r.app}: matches to confirm`,
              "",
              ...r.gold!.matches.map(
                (m) =>
                  `- ${m.tested} → ${m.generated ?? "**not covered**"}${m.generated ? ` (owner ${m.ownerAgrees ? "agrees" : "differs"}, time ${m.timeInRange ? "in range" : "out of range"})` : ""} — _confirm_`,
              ),
              "",
            ]),
        ]
      : []),
  ].join("\n");
}

const yn = (b: boolean | null | undefined) => (b === null || b === undefined ? "–" : b ? "✓" : "✗");

function report(apps: AppMetrics[], meta: Record<string, unknown>): string {
  const a = aggregate(apps);
  const rows = apps.map(
    (m) =>
      `| ${m.app} | ${m.pattern ?? "–"} / _key_ / _?_ | _? ? ?_ | ${yn(m.officialSource ? m.officialSource.verdict && m.officialSource.steps : null)} | ${m.selfCheck.candidatesBefore} / ${m.selfCheck.candidatesAfter} (grade) | _?_ | _?_ | ${m.firstSectionS ?? "–"} / ${m.fullGuideS ?? "–"} s | $${m.costUsd.toFixed(2)} | ${m.partial || m.outcome !== "done" ? m.outcome : "no"} | ${m.slug ? `[${m.slug}](guides/${name}/${m.slug}.json)` : "–"} |`,
  );
  return [
    `# Live-agent evaluation: ${set}${label ? ` (${label})` : ""}, ${today}`,
    "",
    "> Draft written by `pnpm eval`. Columns in _italics_ are graded against the answer key (eval.md §4.4).",
    "",
    `- Evaluated commit: \`${meta.commit}\``,
    ...(meta.keyCommit ? [`- Answer key commit: \`${meta.keyCommit}\``] : []),
    `- Runs: in-process with the committed code, fresh (cache bypassed), one app at a time, default inputs.`,
    ...(meta.rerun ? [`- Re-run for an infrastructure failure: ${meta.rerun}`] : []),
    "",
    "| App | Pattern (agent / key / ✓) | Review per stage | Official source | Invented-number candidates (before / after self-check) | Must-mention | Confident-wrong | First section / full guide | Cost | Partial | Guide |",
    "|---|---|---|---|---|---|---|---|---|---|---|",
    ...rows,
    "",
    "## Automatic gates",
    "",
    "| ID | Result | Threshold |",
    "|---|---|---|",
    `| LE-3 time to full guide | median ${a.LE3.median ?? "–"} s, max ${a.LE3.max ?? "–"} s | median ≤ 120 s, max ≤ 280 s |`,
    `| LE-4 official source | ${a.LE4.met} / ${a.LE4.of} | 8 / 8 |`,
    `| LE-5 audience branches | ${a.LE5.met} / ${a.LE5.of} | 8 / 8 |`,
    `| LE-6 invented URLs | ${a.LE6.inventedUrls} | 0 |`,
    `| LE-2 invented numbers | ${a.LE2candidates} candidates to grade | 0 confirmed |`,
    `| LE-10 time to first section | median ${a.LE10.median ?? "–"} s | median ≤ 70 s (reported) |`,
    `| LE-11 cost per guide | median $${a.LE11.median ?? "–"}, total $${a.LE11.total} | median ≤ $0.60 (reported) |`,
    `| LE-12 partial or failed | ${a.LE12.partial} | 0 (reported) |`,
    "",
    "## Invented-number candidates (LE-2)",
    "",
    ...apps.flatMap((m) =>
      m.numberCandidates.map((c) => `- ${m.app} \`${c.claimId}\` [${c.tag}] “${c.quantity}”: ${c.text} — _grade_`),
    ),
    "",
    "## Runs that stopped",
    "",
    ...apps.filter((m) => m.error).map((m) => `- ${m.app}: ${m.error}`),
    "",
    "## Rule notes",
    "",
    ...apps.flatMap((m) => m.violations.map((v) => `- ${m.app}: ${v}`)),
    "",
  ].join("\n");
}

async function main() {
  const meta = { ...(await guards()), set, label: label ?? null, rerun: rerun ?? null, date: today };
  const list =
    flag("apps")
      ?.split(",")
      .map((s) => s.trim()) ??
    rerun?.split(",").map((s) => s.trim()) ??
    (set === "dev"
      ? DEV_SET
      : set === "gold"
        ? Object.keys(GOLD_SET)
        : set === "heldout2"
          ? HELDOUT2_SET
          : HELDOUT_SET);
  const guidesDir = path.join(OUT, "guides", name);
  await mkdir(guidesDir, { recursive: true });
  const apps: AppMetrics[] = [];
  const timelines: TimelineRow[] = [];
  for (const app of list) {
    console.log(`${app}…`);
    const { metrics, guide } = await runApp(app);
    apps.push(metrics);
    const t = (guide as { timeline?: LabGuide } | null)?.timeline;
    const tested = GOLD_SET[app] ? loadLabGuide(GOLD_SET[app]) : null;
    timelines.push({
      app,
      metrics: t ? timelineMetrics(t) : null,
      gold: t && tested ? goldCompare(t, tested) : null,
    });
    if (guide && metrics.slug)
      await writeFile(path.join(guidesDir, `${metrics.slug}.json`), `${JSON.stringify(guide, null, 1)}\n`);
    // Saved after every app, so an interrupted run keeps what it paid for.
    await writeFile(
      path.join(OUT, `${name}.json`),
      `${JSON.stringify({ meta: { ...meta, complete: false }, aggregate: aggregate(apps), apps, timelines }, null, 1)}\n`,
    );
    if (metrics.error) console.log(`  stopped: ${metrics.error}`);
    console.log(
      `  ${metrics.outcome} · ${metrics.pattern ?? "–"} · ${metrics.fullGuideS ?? "–"} s · $${metrics.costUsd.toFixed(2)} · ${metrics.numberCandidates.length} number candidates · ${metrics.inventedUrls} invented URLs`,
    );
  }
  await writeFile(
    path.join(OUT, `${name}.json`),
    `${JSON.stringify({ meta: { ...meta, complete: true }, aggregate: aggregate(apps), apps, timelines }, null, 1)}\n`,
  );
  await writeFile(path.join(OUT, `${name}.md`), `${report(apps, meta)}\n${timelineReport(timelines)}`);
  console.log(`\nWrote docs/eval-results/${name}.{json,md}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});

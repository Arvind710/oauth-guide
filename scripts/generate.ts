/**
 * Generate one guide locally and print the run (development and the M3
 * acceptance run). Usage: pnpm generate "Asana" [--record name] [--regenerate]
 * Spend is written to the local ledger; the budget guard runs first.
 */
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { anthropicClient } from "@/lib/agent/anthropic";
import { costUsd, type ModelId } from "@/lib/agent/models";
import { safeGet } from "@/lib/agent/probes";
import { startRun } from "@/lib/agent/run";
import { checkInvariants, formatViolations } from "@/lib/rules/invariants";
import type { RunEvent } from "@/lib/schema/events";
import { MemoryStore } from "@/lib/store/memory";
import { recorder, scrubTokens } from "./lib-recording";

const args = process.argv.slice(2);
const query = args.find((a) => !a.startsWith("--") && args[args.indexOf(a) - 1] !== "--record");
const recordName = args.includes("--record") ? args[args.indexOf("--record") + 1] : undefined;
if (!query) {
  console.error('Usage: pnpm generate "<app name or URL>" [--record name]');
  process.exit(1);
}
if (!process.env.ANTHROPIC_API_KEY) {
  console.error("ANTHROPIC_API_KEY is not set (expected in .env.local).");
  process.exit(1);
}

async function main() {
  const rec = recorder(anthropicClient(), safeGet);
  const events: RunEvent[] = [];
  const t0 = Date.now();
  const store = new MemoryStore();
  const { done } = await startRun(
    { query: query!, inputs: {}, regenerate: true },
    {
      model: rec.model,
      probeGet: rec.probe,
      store,
      milestone: "M3",
      purpose: recordName ? `fixture ${recordName}` : `generate ${query}`,
      onEvent: (e) => {
        events.push(e);
        const s = ((Date.now() - t0) / 1000).toFixed(1).padStart(6);
        const line =
          e.type === "activity"
            ? `${e.stage}: ${e.message}${e.detail ? ` (${e.detail})` : ""}`
            : e.type === "section.ready"
              ? `section.ready ${e.section}`
              : e.type === "claim.checked"
                ? null
                : e.type === "run.error"
                  ? `run.error ${e.code}: ${e.message}`
                  : e.type === "run.done"
                    ? `run.done ${e.slug} ${e.version}${e.partial ? " (partial)" : ""}`
                    : e.type;
        if (line) console.log(`${s}s  ${line}`);
      },
    },
  );
  const outcome = await done;
  const cost = Object.values(rec.recording.calls).reduce((sum, r) => sum + costUsd(r.model as ModelId, r.usage), 0);
  const checked = events.filter((e) => e.type === "claim.checked").length;
  console.log(`\n${checked} claims checked · ${((Date.now() - t0) / 1000).toFixed(1)} s · ~$${cost.toFixed(3)}`);
  console.log("Stage timings (ms):", outcome.timingsMs);
  if (outcome.guide) {
    const v = checkInvariants(outcome.guide);
    console.log(v.length === 0 ? "Invariants: all pass" : `Invariant notes:\n${formatViolations(v)}`);
  }
  // Always keep the last run's raw responses locally (gitignored) for debugging.
  await writeFile(
    path.join(process.cwd(), ".ledger", "last-run.json"),
    scrubTokens(JSON.stringify(rec.recording, null, 1)),
  );
  if (recordName) {
    const file = path.join(process.cwd(), "tests", "fixtures", "runs", `${recordName}.json`);
    await writeFile(
      file,
      `${scrubTokens(JSON.stringify({ query, recordedAt: new Date().toISOString(), ...rec.recording, guide: outcome.guide }, null, 1))}\n`,
    );
    console.log(`Recorded ${file}`);
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});

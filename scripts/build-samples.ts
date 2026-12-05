import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { format } from "prettier";
import { ulid } from "ulid";
import { runPipeline } from "@/lib/agent/pipeline";
import { MemoryStore } from "@/lib/store/memory";
import { replayer, type Recording } from "./lib-recording";

/**
 * Builds data/samples/*.json by replaying recorded runs through the current
 * pipeline (no network, no spend). Samples are real pipeline output that has
 * not been human-reviewed; reviewed guides live in data/library (M5).
 *
 *   pnpm build-samples
 */
const FIXTURES = ["github", "gmail"];
const ROOT = path.join(__dirname, "..");

async function main() {
  for (const name of FIXTURES) {
    const fx = JSON.parse(
      readFileSync(path.join(ROOT, "tests", "fixtures", "runs", `${name}.json`), "utf8"),
    ) as Recording & {
      query: string;
    };
    const { model, probe } = replayer(fx);
    const out = await runPipeline(
      { runId: ulid(), query: fx.query, inputs: {}, regenerate: true },
      { model, probeGet: probe, store: new MemoryStore() },
    );
    if (!out.guide) throw new Error(`${name}: replay produced no guide`);
    const file = path.join(ROOT, "data", "samples", `${out.guide.slug}.json`);
    writeFileSync(file, await format(JSON.stringify(out.guide), { parser: "json", printWidth: 120 }));
    console.log(`wrote ${path.relative(ROOT, file)} (${out.guide.version})`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

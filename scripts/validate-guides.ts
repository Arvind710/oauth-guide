/**
 * CI gate (A16): validates every guide in data/library and data/providers.
 *
 * Until the guide schema lands (milestone M2), this only checks that every file
 * is well-formed JSON, so the CI step and its wiring exist from the start.
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const roots = ["data/library", "data/providers"];

async function main() {
  const failures: string[] = [];
  let checked = 0;
  for (const root of roots) {
    const files = (await readdir(root).catch(() => [] as string[])).filter((f) => f.endsWith(".json"));
    for (const file of files) {
      const full = path.join(root, file);
      checked += 1;
      try {
        JSON.parse(await readFile(full, "utf8"));
      } catch (error) {
        failures.push(`${full}: ${(error as Error).message}`);
      }
    }
  }
  if (failures.length > 0) {
    console.error(`validate-guides: ${failures.length} invalid file(s)\n${failures.join("\n")}`);
    process.exit(1);
  }
  console.log(`validate-guides: ${checked} file(s) checked, all valid`);
}

void main();

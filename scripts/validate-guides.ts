/**
 * CI gate (A16, EC-L01): schema and invariants for every committed guide.
 * Usage: pnpm validate-guides [dataDir]   (default: data)
 */
import { validateGuideFiles } from "@/lib/validate/guide-files";

async function main() {
  const root = process.argv[2] ?? "data";
  const reports = await validateGuideFiles(root);
  let errors = 0;
  for (const r of reports) {
    for (const w of r.warnings) console.warn(`warning ${r.file}: ${w}`);
    for (const e of r.errors) console.error(`error   ${r.file}: ${e}`);
    errors += r.errors.length;
  }
  if (errors > 0) {
    console.error(`validate-guides: ${errors} error(s) in ${reports.filter((r) => r.errors.length).length} file(s)`);
    process.exit(1);
  }
  console.log(`validate-guides: ${reports.length} file(s) checked, all valid`);
}

void main();

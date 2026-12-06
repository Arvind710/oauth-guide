/**
 * Delete a generated guide from storage, with its versions, error-lookup
 * entries, feedback and source checks (lib/guides.ts deleteGuide). Library
 * guides are refused. Lists what it would remove unless --yes is given.
 *
 * Usage: pnpm delete-guide <slug> [--yes]
 * Needs UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN for the store to delete from.
 */
import { deleteGuide } from "@/lib/guides";
import { store } from "@/lib/store";

async function main() {
  const [slug, ...rest] = process.argv.slice(2);
  if (!slug) throw new Error("Usage: pnpm delete-guide <slug> [--yes]");
  const s = store();
  if (!s.persistent) throw new Error("No persistent store configured (set the UPSTASH_REDIS_REST_* variables).");
  const yes = rest.includes("--yes");
  const { slugs, removed } = await deleteGuide(s, slug, { dryRun: !yes });
  if (slugs.length === 0) return console.log(`No stored guide for "${slug}".`);
  console.log(`${yes ? "Removed" : "Would remove"} ${slugs.join(", ")}: ${removed.length} entries`);
  for (const r of removed) console.log(`  ${r}`);
  if (!yes) console.log("\nNothing deleted. Run again with --yes to delete.");
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});

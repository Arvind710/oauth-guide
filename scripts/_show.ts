import { readFileSync } from "node:fs";
import { collectClaims } from "@/lib/rules/claims";
import { Guide } from "@/lib/schema/guide";
const [slug, ...ids] = process.argv.slice(2);
const g = Guide.parse(JSON.parse(readFileSync(`data/library/${slug}.json`, "utf8")));
for (const { claim, path } of collectClaims(g)) {
  if (
    ids[0] === "WAIT"
      ? !/\.wait$|estTime|leadTime/.test(path) && !/wait|review.*(week|day)/i.test(claim.id)
      : !ids.includes(claim.id)
  )
    continue;
  console.log(
    `\n${claim.id} @ ${path} [${claim.tag}] ${claim.check.status}\n  ${claim.text}${claim.basis ? `\n  basis: ${claim.basis}` : ""}`,
  );
  for (const s of claim.sources) console.log(`  - ${s.url} | ${s.title} | "${s.quote.slice(0, 160)}"`);
}

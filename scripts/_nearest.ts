import { readFileSync, writeFileSync } from "node:fs";
import { collectClaims } from "@/lib/rules/claims";
import { Guide } from "@/lib/schema/guide";
import { normaliseText } from "./check-quotes";
// Raw page text split into sentences (markup stripped, entities decoded) for verbatim re-quoting.
function sentences(html: string): string[] {
  const t = html
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<\/(p|li|h\d|td|th|div|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
  return t
    .split(/\n|(?<=[.!?])\s+(?=[A-Z])/)
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter((s) => s.length > 20 && s.length < 400);
}
async function main() {
  const miss = JSON.parse(readFileSync(process.argv[2], "utf8")).rows.filter(
    (r: { status: string }) => r.status === "missing",
  );
  const pages = new Map<string, string[]>();
  const out: unknown[] = [];
  for (const slug of ["gmail", "github", "outlook", "shopify"]) {
    const g = Guide.parse(JSON.parse(readFileSync(`data/library/${slug}.json`, "utf8")));
    for (const { claim, path } of collectClaims(g))
      for (const [j, s] of claim.sources.entries()) {
        if (
          !miss.some(
            (m: { guide: string; claimId: string; url: string }) =>
              m.guide === slug && m.claimId === claim.id && m.url === s.url,
          )
        )
          continue;
        const key = s.url.split("#")[0];
        if (!pages.has(key)) pages.set(key, sentences(await (await fetch(key)).text()));
        const qw = new Set(normaliseText(s.quote + " " + claim.text).split(" "));
        const scored = pages
          .get(key)!
          .map((x) => {
            const w = normaliseText(x).split(" ");
            return { x, sc: w.filter((v) => qw.has(v)).length / Math.sqrt(w.length + 4) };
          })
          .sort((a, b) => b.sc - a.sc);
        out.push({
          guide: slug,
          id: claim.id,
          path,
          j,
          tag: claim.tag,
          claim: claim.text,
          url: s.url,
          old: s.quote,
          best: scored.slice(0, 3).map((b) => b.x),
        });
      }
  }
  writeFileSync(process.argv[3], JSON.stringify(out, null, 1));
  console.log(out.length);
}
void main();

/**
 * Quote drift check: fetches every page the library guides cite and reports
 * whether each claim's quote is still on it. Used for the verification
 * sample's sibling checks (eval.md §3.3) and by the weekly health job.
 * Pages that only render with JavaScript are reported as "unreadable", not as drift.
 *
 * Usage: pnpm check-quotes [--guide shopify] [--json out.json]
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { collectClaims } from "@/lib/rules/claims";
import { LabGuide } from "@/lib/schema/guide-v2";
import { Guide } from "@/lib/schema/guide";

const LIBRARY = ["gmail", "github", "notion", "outlook", "shopify"];

/** Lower-case, entity- and markup-free, punctuation-insensitive text for substring checks. */
export function normaliseText(s: string): string {
  return s
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&gt;/g, ">")
    .replace(/&lt;/g, "<")
    .replace(/&quot;|&#34;|&ldquo;|&rdquo;|[“”]/g, '"')
    .replace(/&#39;|&apos;|&rsquo;|&lsquo;|[‘’]/g, "'")
    .replace(/[*_`]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .toLowerCase()
    .trim();
}

/** A quote counts as present if any 8-word window of it appears (tolerates elisions and table markup). */
export function quotePresent(quote: string, page: string): boolean {
  const q = normaliseText(quote).split(" ").filter(Boolean);
  if (q.length === 0) return true;
  if (q.length <= 8) return page.includes(q.join(" "));
  for (let i = 0; i + 8 <= q.length; i += 2) if (page.includes(q.slice(i, i + 8).join(" "))) return true;
  return false;
}

export type QuoteStatus = "present" | "missing" | "unreadable" | "skipped";

async function fetchText(url: string): Promise<string | null> {
  if (url.includes("github.com/Arvind710/oauth-path")) return null; // our own hands-on logs: checked locally
  try {
    const r = await fetch(url, {
      headers: { "user-agent": "oauth-path-quote-check", accept: "text/html", "accept-language": "en-US,en;q=0.9" },
      redirect: "follow",
    });
    if (!r.ok) return null;
    const text = normaliseText(await r.text());
    return text.length < 500 ? null : text;
  } catch {
    return null;
  }
}

async function main() {
  const args = process.argv.slice(2);
  const only = args.includes("--guide") ? args[args.indexOf("--guide") + 1] : undefined;
  const out = args.includes("--json") ? args[args.indexOf("--json") + 1] : undefined;
  const root = process.cwd();
  const rows: { guide: string; claimId: string; tag: string; url: string; status: QuoteStatus }[] = [];
  const pages = new Map<string, Promise<string | null>>();
  // A slug with a timeline guide (data/lab/) is checked by what the site shows; --v1 forces the older library file.
  const v1 = args.includes("--v1");
  for (const slug of only ? [only] : LIBRARY) {
    const labFile = path.join(root, "data", "lab", `${slug}.json`);
    const lab = !v1 && existsSync(labFile);
    const file = lab ? labFile : path.join(root, "data", "library", `${slug}.json`);
    const claims = lab
      ? LabGuide.parse(JSON.parse(readFileSync(file, "utf8"))).phases.flatMap((p) =>
          p.steps.flatMap((s) => s.claims.map((claim) => ({ claim }))),
        )
      : collectClaims(Guide.parse(JSON.parse(readFileSync(file, "utf8"))));
    for (const { claim } of claims)
      for (const s of claim.sources) {
        const key = s.url.split("#")[0];
        if (!pages.has(key)) pages.set(key, fetchText(key));
        const page = await pages.get(key)!;
        const status: QuoteStatus = key.includes("github.com/Arvind710/oauth-path")
          ? "skipped"
          : page === null
            ? "unreadable"
            : quotePresent(s.quote, page)
              ? "present"
              : "missing";
        rows.push({ guide: slug, claimId: claim.id, tag: claim.tag, url: s.url, status });
      }
  }
  const count = (st: QuoteStatus) => rows.filter((r) => r.status === st).length;
  console.log(
    `${rows.length} quotes · present ${count("present")} · missing ${count("missing")} · unreadable ${count("unreadable")} · own logs ${count("skipped")}`,
  );
  for (const r of rows.filter((x) => x.status === "missing"))
    console.log(`MISSING\t${r.guide}\t${r.claimId}\t[${r.tag}]\t${r.url}`);
  const unreadable = [...new Set(rows.filter((x) => x.status === "unreadable").map((r) => r.url.split("#")[0]))];
  for (const u of unreadable) console.log(`UNREADABLE\t${u}`);
  if (out)
    writeFileSync(out, `${JSON.stringify({ checkedOn: new Date().toISOString().slice(0, 10), rows }, null, 1)}\n`);
}

if (process.argv[1]?.endsWith("check-quotes.ts")) void main();

// Shared helpers for the timeline-guide builders (scripts/lab/build-<slug>.mjs).
// A builder copies reviewed library claims by ID (never Composio ones), adds new
// claims with their sources, and writes data/lab/<slug>.json.
import { readFileSync, writeFileSync } from "node:fs";

export const STOP =
  "Stop and ask me before you accept any terms or policy, click Allow or Authorize on a consent screen, publish the app, submit anything for review, or enable billing. Never show, copy or store the client secret.";
export const task = (body) => `${body}\n\n${STOP}`;
export const media = (file, ref, alt, caption) => ({ file, ref, alt, caption });

/**
 * @param {string} slug library guide to copy claims from (data/library/<slug>.json)
 * @param {string} date retrievedAt / lastChecked for new claims
 * @param {Record<string, [string, string]>} sources key → [url, title]
 */
export function builder(slug, date, sources) {
  const lib = JSON.parse(readFileSync(`data/library/${slug}.json`, "utf8"));
  const byId = new Map();
  (function walk(o) {
    if (Array.isArray(o)) return o.forEach(walk);
    if (o && typeof o === "object") {
      if (o.id && o.text && o.tag && o.sources) return void byId.set(o.id, o);
      Object.values(o).forEach(walk);
    }
  })(lib.sections);
  const used = new Set();

  /** Copy a reviewed library claim. Claims that mention Composio are refused. */
  function copy(id) {
    const c = byId.get(id);
    if (!c) throw new Error(`no library claim ${id}`);
    if (/composio/i.test(JSON.stringify(c))) throw new Error(`${id} references Composio`);
    if (used.has(id)) throw new Error(`${id} used twice`);
    used.add(id);
    return structuredClone(c);
  }

  /** A new claim with one source; `anchor` appends #anchor (hands-on log findings). */
  function claim(id, text, tag, src, quote, anchor) {
    if (used.has(id)) throw new Error(`${id} used twice`);
    if (!sources[src]) throw new Error(`no source ${src}`);
    used.add(id);
    const [url, title] = sources[src];
    return {
      id,
      text,
      tag,
      sources: [{ url: anchor ? `${url}#${anchor}` : url, title, retrievedAt: date, quote }],
      lastChecked: date,
      check: { status: "confirmed" },
    };
  }

  const measured = (lo, hi, note) => ({
    activeMin: [lo, hi],
    basis: `Measured in the hands-on run with an agent driving: ${note}.`,
  });

  /** Find a step to patch (hands-on findings are applied after the desk draft). */
  const stepIn = (phases) => (id) => {
    const s = phases.flatMap((p) => p.steps).find((x) => x.id === id);
    if (!s) throw new Error(`no step ${id}`);
    for (const k of ["actions", "media", "pitfalls", "claims", "artifacts", "links"]) s[k] ??= [];
    return s;
  };

  function write(guide) {
    if (/composio/i.test(JSON.stringify(guide))) throw new Error("Composio content found");
    const steps = guide.phases.flatMap((p) => p.steps);
    writeFileSync(`data/lab/${guide.slug}.json`, JSON.stringify(guide, null, 2) + "\n");
    console.log(`wrote data/lab/${guide.slug}.json: ${steps.length} steps, ${used.size} claims`);
  }

  return { copy, claim, measured, stepIn, write, used };
}

/**
 * Add "go there" links to steps (the provider page where the step happens),
 * skipping any the step already links to. Throws on an unknown step ID.
 * @param {{ steps: { id: string, links?: {label: string, url: string}[], actions?: {url?: string}[] }[] }[]} phases
 * @param {Record<string, {label: string, url: string}[]>} links
 */
export function addLinks(phases, links) {
  const steps = phases.flatMap((p) => p.steps);
  for (const [id, add] of Object.entries(links)) {
    const s = steps.find((x) => x.id === id);
    if (!s) throw new Error(`no step ${id}`);
    s.links ??= [];
    for (const l of add)
      if (!s.links.some((x) => x.url === l.url) && !(s.actions ?? []).some((a) => a.url === l.url)) s.links.push(l);
  }
}

/** Mark steps the hands-on run did not do, with why (shown as "Not tried by us"). */
export function markNotTried(phases, reasons) {
  const steps = phases.flatMap((p) => p.steps);
  for (const [id, why] of Object.entries(reasons)) {
    const s = steps.find((x) => x.id === id);
    if (!s) throw new Error(`no step ${id}`);
    s.notTried = why;
  }
}

import { basisKind } from "@/lib/lab/evidence";
import { labSlugs, loadLabGuide } from "@/lib/lab/load";
import { fmtMinutes } from "@/lib/lab/path";
import type { LabOwner } from "@/lib/schema/guide-v2";

/**
 * Measured times as a starting point for generated guides (plan 1b). The
 * tested guides timed each console step while an agent drove the browser;
 * a generated step of the same kind, with no source stating its time, starts
 * from that measured range instead of a guess, and says which runs it came from.
 */

interface Kind {
  id: string;
  /** Matches a step title (tested or generated). */
  title: RegExp;
  /** Only steps with one of these owners count as this kind. */
  owners: LabOwner[];
}

/** Ordered: the first match wins. */
const KINDS: Kind[] = [
  { id: "first-call", title: /\b(first (api )?call|exchange the code)\b/i, owners: ["done-for-you"] },
  { id: "secret", title: /\b(client )?secret\b/i, owners: ["you-only", "your-agent"] },
  {
    id: "authorize",
    title: /\b(authori[sz]e|allow|consent screen.*(open|pass)|open the link|install)\b/i,
    owners: ["you-only"],
  },
  { id: "consent", title: /\b(consent screen|branding|brand)\b/i, owners: ["your-agent", "you-only"] },
  { id: "test-users", title: /\btest users?\b/i, owners: ["your-agent", "you-only"] },
  {
    id: "scopes",
    title: /\b(add|set|configure)\b.*\bscopes?\b|\bdata access\b|\bcapabilities\b/i,
    owners: ["your-agent"],
  },
  {
    id: "project",
    title: /\b(create|set up)\b.*\b(project|dev(elopment)? store)\b|\benable\b.*\bapi\b/i,
    owners: ["your-agent"],
  },
  {
    id: "register",
    title: /\b(register|create|fill in|new)\b.*\b(oauth )?(app|application|client|connection|integration)\b/i,
    owners: ["your-agent", "you-only"],
  },
  {
    id: "account",
    title: /\b(developer|partner)\b.*\b(account|organi[sz]ation)\b|\bsign up\b/i,
    owners: ["you-only"],
  },
];

export interface Prior {
  kind: string;
  activeMin: [number, number];
  basis: string;
}

function measured(): Map<string, { lo: number; hi: number; from: string[] }> {
  const out = new Map<string, { lo: number; hi: number; from: string[] }>();
  for (const slug of labSlugs()) {
    const g = loadLabGuide(slug)!;
    for (const p of g.phases)
      for (const s of p.steps) {
        if (basisKind(s.time.basis) !== "measured") continue;
        const k = kindOf(s.title, s.owner);
        if (!k) continue;
        const m = out.get(k) ?? { lo: Infinity, hi: 0, from: [] };
        m.lo = Math.min(m.lo, s.time.activeMin[0]);
        m.hi = Math.max(m.hi, s.time.activeMin[1]);
        m.from.push(`${g.provider} ${fmtMinutes(s.time.activeMin)}`);
        out.set(k, m);
      }
  }
  return out;
}

export function kindOf(title: string, owner: LabOwner): string | undefined {
  return KINDS.find((k) => k.owners.includes(owner) && k.title.test(title))?.id;
}

let cache: ReturnType<typeof measured> | undefined;

/** The measured range for a step like this one, or undefined when none was timed. */
export function priorFor(title: string, owner: LabOwner): Prior | undefined {
  const k = kindOf(title, owner);
  if (!k) return undefined;
  const m = (cache ??= measured()).get(k);
  if (!m) return undefined;
  return {
    kind: k,
    activeMin: [m.lo, Math.max(m.hi, 1)],
    basis: `Estimate from our measured runs of the same kind of step in other providers' consoles (${m.from.join(", ")}); not measured for this provider.`,
  };
}

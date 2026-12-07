import type { Claim, Tag } from "@/lib/schema/guide";
import type { LabGuide, LabStep } from "@/lib/schema/guide-v2";
import type { Artifact, Filled } from "./templates";

/**
 * What a reader needs to judge a timeline guide: what each evidence tag means,
 * which official pages it draws on, how its times were arrived at, and how to
 * ask the provider what the guide doesn't answer. Pure functions over the
 * guide's own data, shared by the page, the Markdown and the copilot.
 */

/** The tags in the order a reader should trust them, each with what it means in practice. */
export const TAG_KEY: { tag: Tag; name: string; means: string }[] = [
  { tag: "T", name: "Tested", means: "We did this ourselves in the provider's console and saw the result." },
  {
    tag: "T-probe",
    name: "Checked live",
    means: "An automated request to the provider's servers showed it (no sign-in, nothing created).",
  },
  { tag: "S", name: "Official", means: "Stated on the provider's own documentation; the quote and link are attached." },
  {
    tag: "R",
    name: "Reported",
    means: "From developers' reports or third-party pages: forums, issues, blogs. Useful, not authoritative.",
  },
  { tag: "I", name: "Inferred", means: "Our reasoning from the sources, not stated anywhere. Check it if it matters." },
  { tag: "?", name: "Uncertain", means: "Sources are missing or disagree. Treat it as unknown." },
];

const allClaims = (g: LabGuide): Claim[] => {
  const seen = new Map<string, Claim>();
  for (const p of g.phases) for (const s of p.steps) for (const c of s.claims) if (!seen.has(c.id)) seen.set(c.id, c);
  return [...seen.values()];
};

export function tagCounts(g: LabGuide): { total: number; byTag: Partial<Record<Tag, number>> } {
  const claims = allClaims(g);
  const byTag: Partial<Record<Tag, number>> = {};
  for (const c of claims) byTag[c.tag] = (byTag[c.tag] ?? 0) + 1;
  return { total: claims.length, byTag };
}

const bare = (url: string) => url.split("#")[0].replace(/\/$/, "");

/** Every official page the guide's claims quote (S and T-probe), once each, most cited first. */
export function officialPages(g: LabGuide): { url: string; title: string; claims: number }[] {
  const pages = new Map<string, { url: string; title: string; claims: number }>();
  for (const c of allClaims(g)) {
    if (c.tag !== "S" && c.tag !== "T-probe") continue;
    for (const s of c.sources) {
      const key = bare(s.url);
      const p = pages.get(key) ?? { url: key, title: s.title, claims: 0 };
      p.claims++;
      pages.set(key, p);
    }
  }
  return [...pages.values()].sort((a, b) => b.claims - a.claims || a.title.localeCompare(b.title));
}

/**
 * The provider's pages for one step, from the step's own official claims: up
 * to two, skipping any the step already links to.
 */
export function stepDocLinks(step: LabStep, max = 2): { url: string; title: string; quote: string }[] {
  const have = new Set([
    ...step.links.map((l) => bare(l.url)),
    ...step.actions.flatMap((a) => (a.url ? [bare(a.url)] : [])),
  ]);
  const out: { url: string; title: string; quote: string }[] = [];
  for (const c of step.claims) {
    if (c.tag !== "S") continue;
    for (const s of c.sources) {
      const key = bare(s.url);
      if (have.has(key)) continue;
      have.add(key);
      // The quote lets the link open at the sentence the step rests on (lib/text-fragment.ts).
      out.push({ url: s.url.split("#:~:")[0], title: s.title, quote: s.quote });
      if (out.length >= max) return out;
    }
  }
  return out;
}

export type TimeBasis = "measured" | "source" | "estimate";

/** How a step's time was arrived at, read from its basis. */
export function basisKind(basis: string): TimeBasis {
  if (/^measured/i.test(basis)) return "measured";
  // "Work: estimate. Wait: Notion says …" is still an estimate of the work.
  if (/estimate/i.test(basis)) return "estimate";
  return "source";
}

export function timeBasisCounts(g: LabGuide): Record<TimeBasis, number> {
  const out: Record<TimeBasis, number> = { measured: 0, source: 0, estimate: 0 };
  for (const p of g.phases) for (const s of p.steps) out[basisKind(s.time.basis)]++;
  return out;
}

export interface Contact {
  /** How this provider talks to developers, e.g. that reviewers write to the project's owners. */
  note: string;
  channels: { label: string; url: string; use: string }[];
}

const CONTACT_PAGE = /(support|community|forum|discuss|stackoverflow|contact|help)/i;

/**
 * Where to ask the provider. Library guides state it (checked on the provider's
 * pages); for generated guides it is read from the pages the guide cites:
 * support, forum and help pages first, then the provider's main docs site.
 */
export function contactFor(g: LabGuide): Contact {
  if (g.contact) return g.contact;
  const pages = new Map<string, { url: string; title: string }>();
  const hosts = new Map<string, number>();
  for (const c of allClaims(g))
    for (const s of c.sources) {
      let u: URL;
      try {
        u = new URL(s.url);
      } catch {
        continue;
      }
      if (c.tag === "S" || c.tag === "T-probe") hosts.set(u.host, (hosts.get(u.host) ?? 0) + 1);
      if (CONTACT_PAGE.test(u.host + u.pathname)) pages.set(bare(s.url), { url: bare(s.url), title: s.title });
    }
  const channels = [...pages.values()].slice(0, 3).map((p) => ({
    label: p.title,
    url: p.url,
    use: "A support, forum or help page this guide cites.",
  }));
  const docs = [...hosts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (docs)
    channels.push({
      label: `${g.provider}'s developer docs`,
      url: `https://${docs}`,
      use: "Look for Support, Contact or Community on the site; that's where questions about app review go.",
    });
  return {
    note: channels.length
      ? `This guide was researched from ${g.provider}'s pages, and no contact channel for app questions was confirmed. Start from the pages below.`
      : `No contact channel for ${g.provider} was found in this guide's sources.`,
    channels,
  };
}

/** A short, specific question for the provider, filled with the reader's details. Never includes a secret. */
export function askProviderDraft(g: LabGuide, f: Filled): Artifact {
  const v = f.values;
  const purpose = v.purpose ? `, which ${v.purpose}` : "";
  const scopeQ = g.scopeQuestion ?? g.rating?.question;
  const answers = g.questions
    .filter((q) => q.id !== scopeQ && v[`answer_${q.id}`])
    .map((q) => `- ${q.label} ${v[`answer_${q.id}`]}`)
    .join("\n");
  const scopes = f.scopes.length ? `\n- Scopes or permissions: ${f.scopes.join(", ")}` : "";
  return {
    key: "ask-provider",
    lang: "text",
    title: `Question for ${g.provider}`,
    use: `Fill in the brackets, then send it through one of the channels above. Ask the copilot first: if this guide already answers it, you save the wait.`,
    body: `Subject: ${v.appName}: question about our ${g.provider} OAuth app

Hello,

I'm building ${v.appName}${purpose}. Our users connect their ${g.product} accounts through OAuth.

Our setup:
${answers}${scopes}
- Redirect URI: ${v.redirectUri}
- OAuth client ID: [your client ID; never send the client secret]

My question: [one specific question, e.g. "Does our use of these scopes need review before we launch publicly, and what will you need from us?"]

What I've already read: [links to the ${g.provider} pages you checked]

Thank you,
[your name, company and website]`,
  };
}

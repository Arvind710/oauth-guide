import type { ModelClient } from "./anthropic";
import { RESEARCH_GAP_SYSTEM, researchUser } from "./prompts/research";
import { acceptNotes, officialDomainsOf, runPass, type ResearchResult } from "./research";
import type { ResolveOutput } from "./types";
import type { Inputs } from "@/lib/schema/guide";

/**
 * Knowing what is still missing (plan 1e). After research, code checks the
 * notes for the facts a good guide needs, the ones the tested guides have:
 * where to click, what appears, the console page, the endpoints, review, real
 * waits and common errors. Only if some are missing, one bounded research
 * call asks for exactly those. Its notes pass the same URL and quote checks.
 */

export interface Missing {
  topic: string;
  ask: string;
}

type Note = ResearchResult["notes"][number];

const LABEL = /["“][^"”]{2,40}["”]|›|»| > |\bclick\b|\bselect\b/i;
const APPEARS = /client id|appears|you(?:'ll| will) see|is (shown|displayed)|copy the|generated/i;
const CONSOLE_URL =
  /https:\/\/[^\s"')]*(console|dashboard|portal|admin|developer|partners?)[^\s"')]*\/[^\s"')]*(app|setting|credential|client|integration|connection)/i;
/** Looks like a REST read: an api host or a versioned path, or a "me"/"user" resource. */
const FIRST_CALL = /\/\/api[.-]|\/v\d+(\.\d+)?\/|\/(me|user|users\/me|userinfo|whoami)\b/i;
const NUMBER_WAIT = /\b\d+\s*(?:-|–|to)?\s*\d*\s*(business\s+)?(days?|weeks?|months?|hours?)\b/i;

export function missingFacts(notes: Note[]): Missing[] {
  const official = notes.filter((n) => n.kind === "official");
  const reg = official.filter((n) => n.topic === "registration");
  const text = (ns: Note[]) => ns.map((n) => `${n.url} ${n.quote}`).join("\n");
  const out: Missing[] = [];
  if (!reg.some((n) => LABEL.test(n.quote)))
    out.push({
      topic: "registration",
      ask: "the menu path to the page where apps are registered, and the exact button and field labels, quoted from the provider's page",
    });
  if (!reg.some((n) => APPEARS.test(n.quote)))
    out.push({
      topic: "registration",
      ask: "what the console shows once the app is created (for example the client ID and where the secret is generated), quoted",
    });
  if (!CONSOLE_URL.test(text(official)))
    out.push({
      topic: "registration",
      ask: "the URL of the console page where developers create or manage their OAuth apps, as written on an official page",
    });
  const t = text(official.filter((n) => n.topic === "tokens"));
  if (!/authori[sz]e/i.test(t) || !/token/i.test(t))
    out.push({
      topic: "tokens",
      ask: "the exact authorization and token endpoint URLs, and whether PKCE and refresh tokens are supported",
    });
  // A first API call for the generated code: an API URL other than the authorize and token endpoints.
  const apiUrls = [...text(official).matchAll(/https:\/\/[^\s"'`)<>]+/g)].map((m) => m[0]);
  if (!apiUrls.some((u) => FIRST_CALL.test(u) && !/oauth|authori[sz]e|token|login|consent/i.test(u)))
    out.push({
      topic: "tokens",
      ask: "one simple authenticated read that proves a new access token works (the HTTP method and full URL, such as the current user's profile endpoint), quoted from the provider's API reference",
    });
  if (!notes.some((n) => n.topic === "review"))
    out.push({
      topic: "review",
      ask: "whether an app open to any user needs the provider's review or verification, who reviews it, and what it costs",
    });
  if (!notes.some((n) => (n.topic === "wait" || n.topic === "review") && NUMBER_WAIT.test(n.quote)))
    out.push({
      topic: "wait",
      ask: "how long review or approval takes, as the provider states it or developers report it, with the month and year of each report",
    });
  if (notes.filter((n) => n.topic === "errors").length < 2)
    out.push({
      topic: "errors",
      ask: "the most common errors developers hit while registering, connecting or exchanging tokens, each with the fix that worked, quoted",
    });
  return out;
}

/** One bounded call for the missing facts; returns the research with the new notes merged in. */
export async function fillGaps(
  model: ModelClient,
  r: ResolveOutput,
  inputs: Inputs & { assumedDefaults: string[] },
  found: ResearchResult,
): Promise<{ result: ResearchResult; missing: Missing[]; added: number }> {
  const missing = missingFacts(found.notes);
  if (missing.length === 0) return { result: found, missing, added: 0 };
  const official = officialDomainsOf(r);
  const read = [...new Set(found.seen.map((s) => s.url))].slice(0, 20);
  const user = [
    researchUser({ ...r, ...inputs }),
    "",
    "Still missing (find only these):",
    ...missing.map((m) => `- ${m.topic}: ${m.ask}`),
    "",
    `Pages already read (don't fetch again unless one answers a missing item):\n${read.join("\n")}`,
  ].join("\n");
  const pass = await runPass(model, "research.gap", RESEARCH_GAP_SYSTEM, user, [
    { type: "web_search_20260318", name: "web_search", max_uses: 2 },
    { type: "web_fetch_20260318", name: "web_fetch", max_uses: 4 },
  ]);
  const seen = [...found.seen, ...pass.seen];
  const { notes, dropped } = acceptNotes({ notes: pass.out.notes, gaps: [] }, pass.seen, official);
  // New IDs continue after the existing notes.
  const start = found.notes.length;
  const renumbered = notes.map((n, i) => ({ ...n, id: `n${start + i + 1}` }));
  return {
    result: {
      ...found,
      notes: [...found.notes, ...renumbered],
      gaps: [...found.gaps, ...pass.out.gaps.filter((g) => g.topic.trim())].map((g) => ({
        topic: g.topic.trim(),
        howToFindOut: g.howToFindOut?.trim() || "Not stated in the sources read; ask the provider's developer support.",
      })),
      dropped: found.dropped + dropped,
      toolErrors: [...found.toolErrors, ...pass.errors],
      seen,
    },
    missing,
    added: renumbered.length,
  };
}

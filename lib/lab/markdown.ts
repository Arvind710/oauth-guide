import { quoteLink } from "@/lib/text-fragment";
import { askProviderDraft, basisKind, contactFor, officialPages, stepDocLinks, TAG_KEY, tagCounts } from "./evidence";
import { mcpPath } from "./mcp";
import type { LabGuide } from "@/lib/schema/guide-v2";
import { describeAnswers, fmtDays, fmtMinutes, stepsFor, summarize, type Answers } from "./path";
import { fill, fillValues, type LabInputs } from "./templates";

/**
 * The timeline guide as Markdown, for one path and one set of details: what
 * "Copy page" copies, what `/guides/<slug>.md` serves (with the defaults), and
 * what an agent gets. `runbook` keeps only what an agent acts on: the steps,
 * their tasks and stop points, with the owner of each.
 */
const OWNER_MD: Record<string, string> = {
  "done-for-you": "Done for you (this guide)",
  "your-agent": "Your agent can do this",
  "you-only": "Only you",
  provider: "The provider",
  "customer-admin": "Your customer's admin",
};

const TIME_MD = { measured: "measured in our run", source: "from the source", estimate: "our estimate" } as const;

export function renderLabMarkdown(
  g: LabGuide,
  choice: Answers,
  inputs: LabInputs,
  opts: { url?: string; runbook?: boolean } = {},
): string {
  const filled = fillValues(g, inputs, choice);
  const f = (t: string) => fill(t, filled);
  const sum = summarize(g, choice);
  const out: string[] = [];
  out.push(
    `# ${opts.runbook ? `${g.product}: setup runbook for your agent` : (g.headline ?? `${g.product}: from zero to an approved OAuth app`)}`,
  );
  out.push("");
  if (opts.url) out.push(`Source: ${opts.url} (reviewed ${g.lastReviewed})`, "");
  out.push(`Your answers: ${describeAnswers(g, choice)}. App: ${inputs.appName}. Redirect URI: ${inputs.redirectUri}.`);
  out.push(
    `Totals: first working connection ${fmtMinutes(sum.firstConnection.activeMin)}; launch ${fmtMinutes(sum.launch.activeMin)} of work and ${fmtDays(sum.launch.waitDays)} of waiting; ${sum.steps} steps, ${sum.byOwner["you-only"]} only you can do.`,
  );
  out.push("");
  if (opts.runbook) {
    out.push(
      "Rules for the agent: do the steps marked “Your agent can do this” in order, in the developer's signed-in browser or terminal. At every step marked “Only you”, stop and hand back. Never accept terms or policies, click Allow on a consent screen, publish the app, submit for review, enable billing, or read, copy or store a client secret.",
      "",
    );
  } else {
    out.push(...(g.tagline ? [g.tagline, ""] : []), `${g.intro}`, "");
  }
  const mcp = mcpPath(g);
  if (mcp)
    out.push(`> **${mcp.title}.** ${mcp.body}`, ...mcp.caveats.map((c) => `> - ${c}`), `> Source: ${mcp.source}`, "");
  let n = 0;
  for (const p of stepsFor(g, choice)) {
    out.push(`## ${p.title}`, "", p.summary, "");
    for (const s of p.steps) {
      n++;
      const stop = s.owner === "you-only" || s.owner === "provider" || s.owner === "customer-admin";
      out.push(`### ${n}. ${s.title}`, "");
      out.push(
        `${OWNER_MD[s.owner]}${opts.runbook && stop ? " · STOP: hand back to the developer" : ""} · ${fmtMinutes(s.time.activeMin)}${s.time.waitDays?.[1] ? ` · wait ${fmtDays(s.time.waitDays)}` : ""}`,
        "",
      );
      if (!opts.runbook)
        out.push(
          s.why,
          "",
          ...(s.notTried ? [`Not tried by us: ${s.notTried}`, ""] : []),
          `Time: ${TIME_MD[basisKind(s.time.basis)]}. ${s.time.basis}`,
          "",
        );
      if (opts.runbook && s.agentTask) out.push("Task:", "", "```text", f(s.agentTask), "```", "");
      else
        s.actions.forEach((a, i) => {
          out.push(`${i + 1}. ${f(a.do)}${a.url ? ` (${a.url})` : ""}`);
          for (const v of a.values ?? []) out.push(`   - ${v.field}: \`${f(v.value)}\``);
          if (a.expect) out.push(`   - You should see: ${f(a.expect)}`);
        });
      if (s.actions.length && !(opts.runbook && s.agentTask)) out.push("");
      const links = [
        ...s.links.map((l) => `[${l.label}](${l.url})`),
        ...stepDocLinks(s).map((l) => `${g.provider} docs: [${l.title}](${quoteLink(l.url, l.quote)})`),
      ];
      if (links.length) out.push(`Links: ${links.join(" · ")}`, "");
      if (s.pitfalls.length) {
        out.push("What can go wrong:");
        for (const pf of s.pitfalls)
          out.push(
            `- ${pf.blocker ? "**Blocker.** " : ""}${f(pf.what)}${pf.error ? ` \`${pf.error}\`` : ""} Fix: ${f(pf.fix)}`,
          );
        out.push("");
      }
      if (!opts.runbook && s.claims.length) {
        out.push("Evidence:");
        for (const c of s.claims) out.push(`- [${c.tag}] ${c.text}${c.sources[0] ? ` (${c.sources[0].url})` : ""}`);
        out.push("");
      }
    }
  }
  if (!opts.runbook) {
    const contact = contactFor(g);
    out.push(`## If you need to ask ${g.provider}`, "", contact.note, "");
    for (const c of contact.channels) out.push(`- [${c.label}](${c.url}): ${c.use}`);
    const draft = askProviderDraft(g, filled);
    out.push("", `${draft.title} (${draft.use})`, "", "```text", draft.body, "```", "");
    const counts = tagCounts(g);
    out.push(
      "## How we know this",
      "",
      g.testedHandsOn
        ? `The setup steps were done end to end in ${g.provider}'s console on ${g.lastReviewed}; nothing was submitted for review, so launch and review steps come from ${g.provider}'s documentation and developer reports.`
        : `Written by a research agent on ${g.lastReviewed} from ${g.provider}'s documentation and developer reports; a second model checked every claim against its quote. Not tried in ${g.provider}'s console.`,
      "",
      `Evidence tags (${counts.total} facts):`,
    );
    for (const t of TAG_KEY)
      out.push(`- [${t.tag}] ${t.name}${counts.byTag[t.tag] ? ` (${counts.byTag[t.tag]})` : ""}: ${t.means}`);
    out.push(
      "",
      "Times: each step says whether its time was measured in our run, taken from a source, or estimated, and why.",
      "",
    );
    const pages = officialPages(g);
    if (pages.length) {
      out.push(`${g.provider}'s pages this guide uses:`);
      for (const pg of pages) out.push(`- [${pg.title}](${pg.url})`);
      out.push("");
    }
  }
  return (
    out
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim() + "\n"
  );
}

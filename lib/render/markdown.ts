import type { Claim, Guide } from "@/lib/schema/guide";
import { DIFFICULTY_LABEL, OWNER_LABEL, PARTIAL_BANNER, STAGE_LABEL, TAG_LABEL } from "./labels";

/**
 * Canonical Markdown render of a guide (A7, A29). Every claim keeps its tag
 * and numbered sources, so a pasted guide keeps its evidence. Untrusted text
 * is escaped (EC-K02); only http(s) URLs exist in the schema.
 */
export function escapeMarkdown(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/[`*_[\]|#]/g, (c) => `\\${c}`)
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\r?\n/g, " ");
}

class SourceList {
  private readonly urls = new Map<string, { n: number; title: string; retrievedAt: string; quotes: Set<string> }>();

  /** Source numbers for a claim, once each: several quotes from one page share its number. */
  refs(claim: Claim): number[] {
    const ns = claim.sources.map((src) => {
      let entry = this.urls.get(src.url);
      if (!entry) {
        entry = { n: this.urls.size + 1, title: src.title, retrievedAt: src.retrievedAt, quotes: new Set() };
        this.urls.set(src.url, entry);
      }
      if (src.quote.trim()) entry.quotes.add(src.quote.trim());
      return entry.n;
    });
    return [...new Set(ns)];
  }

  render(): string[] {
    return [...this.urls.entries()].flatMap(([url, e]) => [
      `${e.n}. [${escapeMarkdown(e.title)}](${url}) (retrieved ${e.retrievedAt})`,
      ...[...e.quotes].map((q) => `   > ${escapeMarkdown(q)}`),
    ]);
  }
}

const ORIGIN_LABEL = {
  library: "Reviewed library guide",
  live: "Live guide",
  sample: "Sample guide (not yet reviewed)",
};

export function renderMarkdown(
  guide: Guide,
  options: { baseUrl?: string; source?: "library" | "live" | "sample" } = {},
): string {
  const sources = new SourceList();
  const s = guide.sections;
  const out: string[] = [];
  const line = (text = "") => out.push(text);

  const claim = (c: Claim) => {
    const refs = sources.refs(c);
    const status =
      c.check.status === "unknown"
        ? " _(not checked)_"
        : c.check.status === "downgraded"
          ? ` _(downgraded${c.check.note ? `: ${escapeMarkdown(c.check.note)}` : ""})_`
          : c.check.status === "corrected"
            ? " _(corrected)_"
            : "";
    const basis = c.basis ? ` Basis: ${escapeMarkdown(c.basis)}.` : "";
    return `${escapeMarkdown(c.text)}${basis} \`[${c.tag}]\`${refs.length ? ` [${refs.join(", ")}]` : ""}${status}`;
  };
  const bullets = (claims: Claim[], indent = "") => claims.forEach((c) => line(`${indent}- ${claim(c)}`));

  line(`# ${escapeMarkdown(guide.resolved.product)}: the path to an approved OAuth app`);
  line();
  line(
    `Provider: ${escapeMarkdown(guide.resolved.provider)} (${escapeMarkdown(guide.resolved.devDomain)}) · Pattern ${guide.pattern} · ` +
      `${ORIGIN_LABEL[options.source ?? guide.origin]} · Generated ${guide.meta.generatedAt.slice(0, 10)} · Version ${guide.version}`,
  );
  if (options.baseUrl) line(`Permalink: ${options.baseUrl}/guides/${guide.slug}/v/${guide.version}`);
  line();
  if (guide.meta.partial) {
    line(`> **Incomplete.** ${PARTIAL_BANNER}`);
    line();
  }
  if (guide.resolved.assumption) {
    line(`> **Assumed:** ${escapeMarkdown(guide.resolved.assumption)}`);
    line();
  }
  const i = guide.inputs;
  line(
    `Tailored for: audience ${i.audience ?? "all stages"}, account ${i.accountType ?? "not stated"}, ` +
      `restricted data on your servers ${i.dataOnServers === undefined ? "not stated" : i.dataOnServers ? "yes" : "no"}` +
      `${i.useCase ? `, use case "${escapeMarkdown(i.useCase)}"` : ""}.` +
      `${i.assumedDefaults.length ? ` Defaults assumed: ${i.assumedDefaults.map((d) => escapeMarkdown(d.replace(/\.$/, ""))).join("; ")}.` : ""}`,
  );
  line();
  line(
    `Evidence tags: ${Object.entries(TAG_LABEL)
      .map(([t, l]) => `\`[${t}]\` ${l}`)
      .join(" · ")}.`,
  );
  line();

  line("## Verdict");
  line();
  line(`**Do this next:** ${escapeMarkdown(s.verdict.doThisNext.default)}`);
  line();
  for (const v of s.verdict.byStage) {
    line(`### ${STAGE_LABEL[v.stage]}: ${DIFFICULTY_LABEL[v.difficulty]}`);
    line();
    line(`- Why this rating: ${escapeMarkdown(v.difficultyReason)}`);
    line(`- Review: ${claim(v.reviewRequired)}`);
    line(`- When it applies: ${claim(v.trigger)}`);
    line(`- Effort: ${claim(v.effort)}`);
    line(`- Wait: ${claim(v.wait.claim)}`);
    line(`- Cost: ${claim(v.cost.oneOff)}`);
    if (v.cost.recurring) line(`- Recurring cost: ${claim(v.cost.recurring)}`);
    if (v.blockedWayOut) line(`- Way out: ${claim(v.blockedWayOut)}`);
    line();
  }

  line("## Do you need your own OAuth app?");
  line();
  const managed = s.needOwnApp.managedAvailable;
  line(
    `Composio managed app: ${managed === "unknown" ? "unknown" : managed ? "available" : "not available"} (as of ${s.needOwnApp.snapshotDate}).`,
  );
  bullets(s.needOwnApp.claims);
  line();

  line("## Scopes");
  line();
  for (const t of s.scopes.tiers) line(`- \`${escapeMarkdown(t.scope)}\`: ${t.tier}. ${claim(t.claim)}`);
  if (s.scopes.options.length) {
    line();
    line("### Your options");
    line();
    for (const o of s.scopes.options) {
      line(`- **${escapeMarkdown(o.title)}**: ${escapeMarkdown(o.tradeoff)}`);
      bullets(o.claims, "  ");
    }
  }
  line();

  if (s.startNow.length) {
    line("## Start now (long lead time)");
    line();
    for (const n of s.startNow) {
      line(`- **${escapeMarkdown(n.item)}** (${OWNER_LABEL[n.owner]})${n.leadTime ? `: ${claim(n.leadTime)}` : ""}`);
      bullets(n.claims, "  ");
    }
    line();
  }

  line("## Steps");
  for (const stage of ["testing", "private", "public", "after_approval"] as const) {
    const steps = s.steps.filter((st) => st.stage === stage);
    if (!steps.length) continue;
    line();
    line(`### ${STAGE_LABEL[stage]}`);
    line();
    steps.forEach((st, n) => {
      const meta = [
        `who: ${OWNER_LABEL[st.owner]}`,
        st.environment && `environment: ${st.environment}`,
        `journey ${st.journeyState}`,
      ];
      line(`${n + 1}. **${escapeMarkdown(st.title)}** (${meta.filter(Boolean).join(" · ")})`);
      if (st.estTime) line(`   - Time: ${claim(st.estTime)}`);
      bullets(st.claims, "   ");
      st.checklist?.forEach((c) => line(`   - [ ] ${escapeMarkdown(c.item)}: ${claim(c.claim)}`));
      if (st.officialLink) line(`   - Official page: ${st.officialLink}`);
    });
  }
  line();

  if (s.afterApproval.length) {
    line("## After approval");
    line();
    for (const a of s.afterApproval) {
      line(`- **${escapeMarkdown(a.obligation)}**${a.recurrence ? ` (${escapeMarkdown(a.recurrence)})` : ""}`);
      bullets(a.claims, "  ");
    }
    line();
  }

  line("## What your users will see");
  line();
  for (const u of s.usersSee.byStage) {
    line(`- ${STAGE_LABEL[u.stage]}:`);
    bullets(u.claims, "  ");
  }
  if (s.usersSee.briefingNote.trim()) {
    line();
    line("**Briefing note for pilot users:**");
    line();
    line(`> ${escapeMarkdown(s.usersSee.briefingNote)}`);
  }
  line();

  line("## Blockers");
  line();
  for (const b of s.blockers) {
    line(`- **${escapeMarkdown(b.title)}** (journey ${b.journeyState}): ${claim(b.cause)}`);
    if (b.cause.errorStrings?.length)
      line(`  - Error text: ${b.cause.errorStrings.map((e) => `\`${e.replace(/`/g, "'")}\``).join(", ")}`);
    bullets(b.recovery, "  ");
  }
  line();

  if (s.adminKit.when.length || s.adminKit.note.trim()) {
    line("## Customer-admin kit");
    line();
    bullets(s.adminKit.when);
    if (s.adminKit.note.trim()) {
      line();
      line(`> ${escapeMarkdown(s.adminKit.note)}`);
    }
    line();
  }

  line("## Composio");
  line();
  bullets(s.composio.claims);
  if (s.composio.callbackUri) line(`- Callback URI: ${claim(s.composio.callbackUri)}`);

  if (s.followUps.length > 0) {
    line("");
    line("## Follow-up research");
    line(
      "Answers to questions asked in the guide copilot: researched and self-checked by the agent, not reviewed by a person.",
    );
    for (const f of s.followUps) {
      line("");
      line(`### ${f.topic} (${f.answeredAt})`);
      bullets(f.claims);
    }
  }
  line();

  const e = s.evidence;
  line("## Evidence");
  line();
  if (e.conflicts.length)
    e.conflicts.forEach((c) =>
      line(`- Sources disagree on ${escapeMarkdown(c.topic)} (claims ${c.claims.join(", ")}).`),
    );
  if (e.corrections.length)
    e.corrections.forEach((c) =>
      line(
        `- Corrected ${c.claimId}: "${escapeMarkdown(c.before)}" → "${escapeMarkdown(c.after)}" (${escapeMarkdown(c.reason)}).`,
      ),
    );
  if (e.unknowns.length)
    e.unknowns.forEach((u) =>
      line(`- Unknown: ${escapeMarkdown(u.topic)}. How to find out: ${escapeMarkdown(u.howToFindOut)}`),
    );
  if (!e.conflicts.length && !e.corrections.length && !e.unknowns.length)
    line("No conflicts, corrections or unknowns recorded.");
  if (guide.probes.length) {
    line();
    line("Automated checks:");
    guide.probes.forEach((p) => line(`- ${p.url} (${p.at.slice(0, 10)}, ${p.status}): ${escapeMarkdown(p.summary)}`));
  }
  line();

  line("## Sources");
  line();
  out.push(...sources.render());
  line();
  return out.join("\n");
}

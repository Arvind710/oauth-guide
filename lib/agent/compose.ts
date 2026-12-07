import type { z } from "zod";
import type { Claim, Guide } from "@/lib/schema/guide";
import { parseStructured, type ModelClient, type ModelResult } from "./anthropic";
import { COMPOSE_SYSTEM, composeUser } from "./prompts/compose";
import { ComposeOutput, ComposeOutputRecorded } from "./types";

/**
 * P4c compose (A37): one structured call that writes per-step instructions,
 * times and OAuth details from the checked guide. The converter
 * (to-timeline.ts) enforces the rules; a failure here leaves the code-only
 * conversion.
 */

const line = (c: Claim) => `  [${c.id}] (${c.tag}) ${c.text}`;
const noComposio = (x: unknown) => !/composio/i.test(JSON.stringify(x));

/** The checked guide as compact text: steps with their claims, then everything else the steps may need. */
export function composeContext(g: Guide): string {
  const s = g.sections;
  const out: string[] = [
    `Product: ${g.resolved.product} (${g.resolved.provider}); pattern ${g.pattern}.`,
    "",
    "Steps:",
  ];
  const step = (id: string, title: string, owner: string, claims: Claim[], extra: string[] = []) => {
    out.push(
      `- ${id} · ${owner} · ${title}`,
      ...extra.map((e) => `  item: ${e}`),
      ...claims.filter(noComposio).map(line),
    );
  };
  for (const x of s.startNow.filter(noComposio))
    step(x.id, x.item, x.owner, [...x.claims, ...(x.leadTime ? [x.leadTime] : [])]);
  for (const st of s.steps.filter((st) => noComposio({ id: st.id, title: st.title })))
    step(
      st.id,
      `${st.title} (${st.stage})`,
      st.owner,
      [...st.claims, ...(st.checklist ?? []).map((c) => c.claim), ...(st.estTime ? [st.estTime] : [])],
      (st.checklist ?? []).map((c) => c.item),
    );
  s.afterApproval.filter(noComposio).forEach((x, i) => step(`after-${i + 1}`, x.obligation, "developer", x.claims));
  out.push("", "Verdicts by audience:");
  for (const v of s.verdict.byStage)
    out.push(
      `- ${v.stage}: ${v.difficulty}`,
      ...[v.reviewRequired, v.effort, v.wait.claim].filter(noComposio).map(line),
    );
  out.push("", "Known problems:");
  for (const b of s.blockers.filter(noComposio)) out.push(`- ${b.title}`, line(b.cause), ...b.recovery.map(line));
  out.push(
    "",
    "Scopes:",
    ...s.scopes.tiers.filter(noComposio).map((t) => `- scope ${t.scope}: ${line(t.claim).trim()}`),
  );
  out.push("", "Probes:", ...g.probes.map((p) => `- ${p.url} → ${p.summary}`));
  return out.join("\n");
}

export async function compose(model: ModelClient, g: Guide): Promise<{ data: ComposeOutput; result: ModelResult }> {
  const result = await model.call({
    key: "compose",
    stage: "compose",
    system: COMPOSE_SYSTEM,
    messages: [{ role: "user", content: composeUser(composeContext(g)) }],
    schema: ComposeOutput,
  });
  return { data: parseStructured(ComposeOutputRecorded as z.ZodType<ComposeOutput>, result.final), result };
}

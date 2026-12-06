import type { Claim, Guide } from "@/lib/schema/guide";

export interface LocatedClaim {
  claim: Claim;
  /** JSON path within the guide, e.g. `sections.steps[2].claims[0]`. */
  path: string;
}

/** Every claim in a guide, with its location, in render order. */
export function collectClaims(guide: Guide): LocatedClaim[] {
  const out: LocatedClaim[] = [];
  const add = (claim: Claim | undefined, path: string) => claim && out.push({ claim, path });
  const addAll = (claims: Claim[], path: string) => claims.forEach((c, i) => add(c, `${path}[${i}]`));
  const s = guide.sections;

  s.verdict.byStage.forEach((v, i) => {
    const p = `sections.verdict.byStage[${i}]`;
    add(v.reviewRequired, `${p}.reviewRequired`);
    add(v.trigger, `${p}.trigger`);
    add(v.effort, `${p}.effort`);
    add(v.wait.claim, `${p}.wait.claim`);
    add(v.cost.oneOff, `${p}.cost.oneOff`);
    add(v.cost.recurring, `${p}.cost.recurring`);
    add(v.blockedWayOut, `${p}.blockedWayOut`);
  });
  addAll(s.needOwnApp.claims, "sections.needOwnApp.claims");
  s.scopes.tiers.forEach((t, i) => add(t.claim, `sections.scopes.tiers[${i}].claim`));
  s.scopes.options.forEach((o, i) => addAll(o.claims, `sections.scopes.options[${i}].claims`));
  s.startNow.forEach((n, i) => {
    add(n.leadTime, `sections.startNow[${i}].leadTime`);
    addAll(n.claims, `sections.startNow[${i}].claims`);
  });
  s.steps.forEach((st, i) => {
    const p = `sections.steps[${i}]`;
    add(st.estTime, `${p}.estTime`);
    st.checklist?.forEach((c, j) => add(c.claim, `${p}.checklist[${j}].claim`));
    addAll(st.claims, `${p}.claims`);
  });
  s.afterApproval.forEach((a, i) => addAll(a.claims, `sections.afterApproval[${i}].claims`));
  s.usersSee.byStage.forEach((u, i) => addAll(u.claims, `sections.usersSee.byStage[${i}].claims`));
  s.blockers.forEach((b, i) => {
    add(b.cause, `sections.blockers[${i}].cause`);
    addAll(b.recovery, `sections.blockers[${i}].recovery`);
  });
  addAll(s.adminKit.when, "sections.adminKit.when");
  addAll(s.composio.claims, "sections.composio.claims");
  add(s.composio.callbackUri, "sections.composio.callbackUri");
  s.followUps.forEach((f, i) => addAll(f.claims, `sections.followUps[${i}].claims`));
  return out;
}

export function claimIndex(guide: Guide): Map<string, Claim> {
  return new Map(collectClaims(guide).map(({ claim }) => [claim.id, claim]));
}

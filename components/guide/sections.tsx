import { OWNER_LABEL, STAGE_LABEL } from "@/lib/render/labels";
import { renderAdminNote, renderBriefingNote } from "@/lib/render/notes";
import type { Guide, Owner, Step } from "@/lib/schema/guide";
import { CopyButton } from "@/components/site/copy-button";
import { agentBlock, markdownUrl } from "@/lib/share";
import { DoneItem, DoThisNextText } from "@/components/copilot/journey";
import { ClaimList, ClaimText } from "./claim-text";
import { VerdictCard } from "./verdict-card";

/**
 * The guide's sections (architecture §4, PM step 14). Each takes the whole
 * guide so the table of contents and the page agree on what is shown.
 */
export interface SectionDef {
  id: string;
  title: string;
  show: (g: Guide) => boolean;
  Component: (props: { guide: Guide; guideUrl: string; feedback: boolean }) => React.ReactNode;
}

export function SectionShell({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section
      id={id}
      data-section
      aria-labelledby={`${id}-h`}
      className="scroll-mt-20 border-t pt-8 first:border-t-0 first:pt-0 data-[highlight=true]:-mx-3 data-[highlight=true]:rounded-xl data-[highlight=true]:border-l-4 data-[highlight=true]:border-l-primary/60 data-[highlight=true]:px-3"
    >
      <h2 id={`${id}-h`} className="mb-4 text-xl font-semibold tracking-tight">
        <a href={`#${id}`} className="hover:underline focus-visible:underline">
          {title}
        </a>
      </h2>
      <div className="space-y-4 text-[15px] leading-relaxed">{children}</div>
    </section>
  );
}

const Empty = ({ children }: { children: React.ReactNode }) => (
  <p className="text-sm text-muted-foreground">{children}</p>
);

const OwnerBadge = ({ owner }: { owner: Owner }) => (
  <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">Who: {OWNER_LABEL[owner]}</span>
);

function Verdict({ guide, feedback }: { guide: Guide; feedback: boolean }) {
  const v = guide.sections.verdict;
  return (
    <>
      <div className="rounded-xl border-2 border-primary/20 bg-primary/5 p-4" role="note" aria-label="Do this next">
        <p className="text-xs font-semibold tracking-wide text-foreground/80 uppercase">Do this next</p>
        <p className="mt-1 text-base font-medium" aria-live="polite">
          <DoThisNextText fallback={v.doThisNext.default} />
        </p>
      </div>
      {v.byStage.length === 0 ? (
        <Empty>No stage verdicts: see the notes above.</Empty>
      ) : (
        <div className="grid gap-4">
          {v.byStage.map((sv) => (
            <VerdictCard key={sv.stage} verdict={sv} slug={guide.slug} version={guide.version} feedback={feedback} />
          ))}
        </div>
      )}
    </>
  );
}

function NeedOwnApp({ guide }: { guide: Guide }) {
  const n = guide.sections.needOwnApp;
  const managed = n.managedAvailable === "unknown" ? "unknown" : n.managedAvailable ? "available" : "not available";
  return (
    <>
      <p>
        Composio managed app: <strong>{managed}</strong>{" "}
        <span className="text-sm text-muted-foreground">(as of {n.snapshotDate})</span>
      </p>
      <ClaimList claims={n.claims} />
    </>
  );
}

function Scopes({ guide }: { guide: Guide }) {
  const s = guide.sections.scopes;
  return (
    <>
      {s.tiers.length > 0 ? (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <caption className="sr-only">Scopes and their review tier</caption>
            <thead className="bg-muted/50 text-left text-xs tracking-wide text-muted-foreground uppercase">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">
                  Scope
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Tier
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Why
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {s.tiers.map((t) => (
                <tr key={`${t.scope}-${t.claim.id}`} className="align-top">
                  <td className="px-3 py-2">
                    <code className="font-mono text-xs break-all">{t.scope}</code>
                  </td>
                  <td className="px-3 py-2 capitalize">{t.tier}</td>
                  <td className="px-3 py-2">
                    <ClaimText claim={t.claim} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>No scope tiers recorded.</Empty>
      )}
      {s.options.length > 0 && (
        <div>
          <h3 className="mb-2 font-semibold">Your options</h3>
          <ul className="space-y-3">
            {s.options.map((o) => (
              <li key={o.title} className="rounded-lg border p-3">
                <p className="font-medium">{o.title}</p>
                <p className="text-sm text-muted-foreground">{o.tradeoff}</p>
                <ClaimList claims={o.claims} className="mt-2 list-disc space-y-1.5 pl-5 text-sm" />
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function StartNow({ guide }: { guide: Guide }) {
  return (
    <ul className="space-y-3">
      {guide.sections.startNow.map((n) => (
        <DoneItem key={n.id} id={n.id} className="rounded-lg border p-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{n.item}</span>
            <OwnerBadge owner={n.owner} />
          </div>
          {n.leadTime && (
            <div className="mt-1 text-sm">
              Lead time: <ClaimText claim={n.leadTime} />
            </div>
          )}
          <ClaimList claims={n.claims} className="mt-2 list-disc space-y-1.5 pl-5 text-sm" />
        </DoneItem>
      ))}
    </ul>
  );
}

function StepItem({ step, n }: { step: Step; n: number }) {
  return (
    <DoneItem id={step.id} journeyState={step.journeyState} className="relative scroll-mt-20 rounded-lg border p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h4 className="font-medium">
          <span className="mr-2 text-muted-foreground">{n}.</span>
          {step.title}
        </h4>
        <div className="flex flex-wrap gap-1.5">
          <OwnerBadge owner={step.owner} />
          {step.environment && (
            <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
              Env: {step.environment}
            </span>
          )}
        </div>
      </div>
      {step.estTime && (
        <div className="mt-1 text-sm">
          Time: <ClaimText claim={step.estTime} />
        </div>
      )}
      <ClaimList claims={step.claims} className="mt-2 list-disc space-y-1.5 pl-5 text-sm" />
      {step.checklist && step.checklist.length > 0 && (
        <div className="mt-3">
          <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Submission checklist</p>
          <ul className="mt-1 space-y-1.5 text-sm">
            {step.checklist.map((c) => (
              <li key={c.claim.id} className="flex gap-2">
                <span aria-hidden="true" className="mt-1 size-3.5 shrink-0 rounded-sm border" />
                <span>
                  <span className="font-medium">{c.item}:</span> <ClaimText claim={c.claim} />
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {step.officialLink && (
        <a
          href={step.officialLink}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-block text-sm underline underline-offset-2"
        >
          Official page ↗
        </a>
      )}
    </DoneItem>
  );
}

function Steps({ guide }: { guide: Guide }) {
  return (
    <>
      {(["testing", "private", "public", "after_approval"] as const).map((stage) => {
        const steps = guide.sections.steps.filter((s) => s.stage === stage);
        if (steps.length === 0) return null;
        return (
          <div key={stage}>
            <h3 className="mb-2 font-semibold">{STAGE_LABEL[stage]}</h3>
            <ol className="space-y-3">
              {steps.map((st, i) => (
                <StepItem key={st.id} step={st} n={i + 1} />
              ))}
            </ol>
          </div>
        );
      })}
    </>
  );
}

function AfterApproval({ guide }: { guide: Guide }) {
  return (
    <ul className="space-y-3">
      {guide.sections.afterApproval.map((a) => (
        <li key={a.obligation} className="rounded-lg border p-3">
          <p className="font-medium">
            {a.obligation}
            {a.recurrence && <span className="font-normal text-muted-foreground"> ({a.recurrence})</span>}
          </p>
          <ClaimList claims={a.claims} className="mt-2 list-disc space-y-1.5 pl-5 text-sm" />
        </li>
      ))}
    </ul>
  );
}

function UsersSee({ guide, guideUrl }: { guide: Guide; guideUrl: string }) {
  const u = guide.sections.usersSee;
  return (
    <>
      {u.byStage.map((s) => (
        <div key={s.stage}>
          <h3 className="mb-1 font-semibold">{STAGE_LABEL[s.stage]}</h3>
          <ClaimList claims={s.claims} />
        </div>
      ))}
      {u.briefingNote.trim() && (
        <div className="rounded-lg border bg-muted/30 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">Briefing note for pilot users</h3>
            <CopyButton label="Copy note" text={renderBriefingNote(guide, guideUrl)} />
          </div>
          <p className="mt-2 text-sm whitespace-pre-line">{u.briefingNote}</p>
        </div>
      )}
    </>
  );
}

function Blockers({ guide }: { guide: Guide }) {
  return (
    <ul className="space-y-3">
      {guide.sections.blockers.map((b) => (
        <li key={b.cause.id} className="rounded-lg border p-4">
          <p className="font-medium">{b.title}</p>
          <div className="mt-1 text-sm">
            <ClaimText claim={b.cause} />
          </div>
          {b.cause.errorStrings && b.cause.errorStrings.length > 0 && (
            <p className="mt-2 flex flex-wrap gap-1.5 text-xs">
              <span className="text-muted-foreground">Error text:</span>
              {b.cause.errorStrings.map((e) => (
                <code key={e} className="rounded bg-muted px-1.5 py-0.5 font-mono break-all">
                  {e}
                </code>
              ))}
            </p>
          )}
          {b.recovery.length > 0 && (
            <div className="mt-2">
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">How to recover</p>
              <ClaimList claims={b.recovery} className="mt-1 list-disc space-y-1.5 pl-5 text-sm" />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

function AdminKit({ guide, guideUrl }: { guide: Guide; guideUrl: string }) {
  const a = guide.sections.adminKit;
  return (
    <>
      <ClaimList claims={a.when} />
      {a.note.trim() && (
        <div className="rounded-lg border bg-muted/30 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">Note to forward to your customer&apos;s admin</h3>
            <CopyButton label="Copy note" text={renderAdminNote(guide, guideUrl)} />
          </div>
          <p className="mt-2 text-sm whitespace-pre-line">{a.note}</p>
        </div>
      )}
    </>
  );
}

function Composio({ guide }: { guide: Guide }) {
  const c = guide.sections.composio;
  return (
    <>
      <ClaimList claims={c.claims} />
      {c.callbackUri && (
        <div>
          Callback URI: <ClaimText claim={c.callbackUri} />
        </div>
      )}
    </>
  );
}

function CodingAgent({ guide, guideUrl }: { guide: Guide; guideUrl: string }) {
  const u = new URL(guideUrl);
  const md = markdownUrl(u.origin, guide.slug, u.pathname.includes("/v/") ? guide.version : undefined);
  const block = agentBlock(guide, guideUrl, md);
  return (
    <>
      <p className="text-sm text-muted-foreground">
        Paste this into Claude Code, Cursor or another coding agent. It lists the exact values, marks which steps the
        agent can do and where it must stop and hand back to you, and keeps each value&apos;s evidence tag.
      </p>
      <div className="mt-3 flex items-center gap-2">
        <CopyButton label="Copy for your agent" text={block} />
      </div>
      <details className="mt-3 rounded-lg border">
        <summary className="cursor-pointer px-3 py-2 text-sm">Show the block</summary>
        <pre className="max-h-96 overflow-auto border-t px-3 py-2 text-xs whitespace-pre-wrap">{block}</pre>
      </details>
    </>
  );
}

function FollowUps({ guide }: { guide: Guide }) {
  return (
    <>
      <p className="text-sm text-muted-foreground">
        Answers to questions asked in the guide copilot: researched and self-checked by the agent, not reviewed by a
        person.
      </p>
      {guide.sections.followUps.map((f) => (
        <div key={f.id} id={f.id} className="scroll-mt-20">
          <h3 className="font-semibold">
            {f.topic} <span className="text-xs font-normal text-muted-foreground">({f.answeredAt})</span>
          </h3>
          <ClaimList claims={f.claims} className="mt-2 list-disc space-y-1.5 pl-5 text-sm" />
        </div>
      ))}
    </>
  );
}

function Evidence({ guide }: { guide: Guide }) {
  const e = guide.sections.evidence;
  const none = !e.conflicts.length && !e.corrections.length && !e.unknowns.length;
  return (
    <>
      {none && <Empty>No conflicts, corrections or unknowns recorded.</Empty>}
      {e.corrections.length > 0 && (
        <div>
          <h3 className="mb-1 font-semibold">Corrected by the self-check</h3>
          <ul className="list-disc space-y-1.5 pl-5 text-sm">
            {e.corrections.map((c) => (
              <li key={c.claimId}>
                <a href={`#claim-${c.claimId}`} className="underline underline-offset-2">
                  {c.claimId}
                </a>
                : <del className="text-muted-foreground">{c.before}</del> → {c.after}{" "}
                <span className="text-muted-foreground">({c.reason})</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {e.conflicts.length > 0 && (
        <div>
          <h3 className="mb-1 font-semibold">Sources disagree</h3>
          <ul className="list-disc space-y-1.5 pl-5 text-sm">
            {e.conflicts.map((c) => (
              <li key={c.topic}>
                {c.topic}:{" "}
                {c.claims.map((id, i) => (
                  <span key={id}>
                    {i > 0 && ", "}
                    <a href={`#claim-${id}`} className="underline underline-offset-2">
                      {id}
                    </a>
                  </span>
                ))}
              </li>
            ))}
          </ul>
        </div>
      )}
      {e.unknowns.length > 0 && (
        <div>
          <h3 className="mb-1 font-semibold">Unknown, and how to find out</h3>
          <ul className="list-disc space-y-1.5 pl-5 text-sm">
            {e.unknowns.map((u) => (
              <li key={u.topic}>
                <span className="font-medium">{u.topic}.</span> {u.howToFindOut}
              </li>
            ))}
          </ul>
        </div>
      )}
      {guide.probes.length > 0 && (
        <div>
          <h3 className="mb-1 font-semibold">Automated checks</h3>
          <ul className="list-disc space-y-1.5 pl-5 text-sm">
            {guide.probes.map((p) => (
              <li key={`${p.url}-${p.at}`}>
                <code className="font-mono text-xs break-all">{p.url}</code>{" "}
                <span className="text-muted-foreground">
                  ({p.at.slice(0, 10)}, {p.status})
                </span>
                : {p.summary}
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

export const SECTIONS: SectionDef[] = [
  { id: "verdict", title: "Verdict", show: () => true, Component: Verdict },
  { id: "need-own-app", title: "Do you need your own OAuth app?", show: () => true, Component: NeedOwnApp },
  {
    id: "scopes",
    title: "Scopes",
    show: (g) => g.sections.scopes.tiers.length + g.sections.scopes.options.length > 0,
    Component: Scopes,
  },
  { id: "start-now", title: "Start now", show: (g) => g.sections.startNow.length > 0, Component: StartNow },
  { id: "steps", title: "Steps", show: (g) => g.sections.steps.length > 0, Component: Steps },
  {
    id: "coding-agent",
    title: "For your coding agent",
    show: (g) => g.sections.steps.length > 0,
    Component: CodingAgent,
  },
  {
    id: "after-approval",
    title: "After approval",
    show: (g) => g.sections.afterApproval.length > 0,
    Component: AfterApproval,
  },
  {
    id: "users-see",
    title: "What your users will see",
    show: (g) => g.sections.usersSee.byStage.length > 0 || g.sections.usersSee.briefingNote.trim() !== "",
    Component: UsersSee,
  },
  { id: "blockers", title: "Blockers", show: (g) => g.sections.blockers.length > 0, Component: Blockers },
  {
    id: "admin-kit",
    title: "Customer-admin kit",
    show: (g) => g.sections.adminKit.when.length > 0 || g.sections.adminKit.note.trim() !== "",
    Component: AdminKit,
  },
  { id: "composio", title: "Composio", show: (g) => g.sections.composio.claims.length > 0, Component: Composio },
  { id: "follow-ups", title: "Follow-up research", show: (g) => g.sections.followUps.length > 0, Component: FollowUps },
  { id: "evidence", title: "Evidence", show: () => true, Component: Evidence },
];

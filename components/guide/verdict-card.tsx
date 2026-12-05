import { cn } from "cn";
import { DIFFICULTY_LABEL, STAGE_LABEL } from "@/lib/render/labels";
import type { Difficulty, StageVerdict } from "@/lib/schema/guide";
import { ClaimText } from "./claim-text";
import { FeedbackButtons } from "./feedback-buttons";

const DIFFICULTY_STYLE: Record<Difficulty, string> = {
  easy: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
  moderate: "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200",
  hard: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  very_hard: "bg-orange-100 text-orange-950 dark:bg-orange-950 dark:text-orange-200",
  blocked: "bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-200",
};

export function DifficultyBadge({ difficulty }: { difficulty: Difficulty }) {
  return (
    <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", DIFFICULTY_STYLE[difficulty])}>
      {DIFFICULTY_LABEL[difficulty]}
    </span>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 py-2 sm:grid-cols-[8.5rem_1fr] sm:gap-3">
      <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</dt>
      <dd className="text-sm leading-relaxed">{children}</dd>
    </div>
  );
}

/**
 * One audience stage of the verdict (A22, A34): difficulty from the published
 * rule, the trigger, review, effort, wait with its basis, cost, and the way
 * out when the account type is blocked.
 */
export function VerdictCard({
  verdict,
  slug,
  version,
  feedback = true,
}: {
  verdict: StageVerdict;
  slug: string;
  version: string;
  feedback?: boolean;
}) {
  const v = verdict;
  return (
    <article
      aria-labelledby={`verdict-${v.stage}`}
      className="rounded-xl border bg-card p-4 text-card-foreground shadow-xs"
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={`verdict-${v.stage}`} className="text-base font-semibold">
          {STAGE_LABEL[v.stage]}
        </h3>
        <DifficultyBadge difficulty={v.difficulty} />
      </header>
      <p className="mt-1 text-sm text-muted-foreground">{v.difficultyReason}</p>
      <dl className="mt-2 divide-y">
        <Row label="When it applies">
          <ClaimText claim={v.trigger} />
        </Row>
        <Row label="Review">
          <ClaimText claim={v.reviewRequired} />
        </Row>
        <Row label="Effort">
          <ClaimText claim={v.effort} />
        </Row>
        <Row label="Wait">
          <ClaimText claim={v.wait.claim} />
        </Row>
        <Row label="Cost">
          <ClaimText claim={v.cost.oneOff} />
          {v.cost.recurring && (
            <div className="mt-1">
              Recurring: <ClaimText claim={v.cost.recurring} />
            </div>
          )}
        </Row>
        {v.blockedWayOut && (
          <Row label="Way out">
            <ClaimText claim={v.blockedWayOut} />
          </Row>
        )}
      </dl>
      {feedback && (
        <div className="mt-3 border-t pt-3">
          <FeedbackButtons slug={slug} version={version} stage={v.stage} />
        </div>
      )}
    </article>
  );
}

import type { Claim } from "@/lib/schema/guide";
import { quoteLink } from "@/lib/text-fragment";
import { TagChip } from "./tag-chip";

const STATUS: Record<Exclude<Claim["check"]["status"], "confirmed">, { label: string; className: string }> = {
  unknown: { label: "not checked", className: "text-muted-foreground" },
  downgraded: { label: "downgraded", className: "text-amber-800 dark:text-amber-300" },
  corrected: { label: "corrected", className: "text-sky-800 dark:text-sky-300" },
};

/**
 * One claim: text, basis, evidence tag, sources and self-check status.
 * Every claim shown on the site goes through this component, so no claim is
 * shown without its tag (M4 acceptance). Sources open in a native
 * <details>, so they work without JavaScript and with the keyboard; each link
 * opens the source at the quoted words (lib/text-fragment.ts).
 */
export function ClaimText({
  claim,
  as: Tag = "span",
  sourceChangedOn,
}: {
  claim: Claim;
  as?: "span" | "p" | "div";
  /** Set when the weekly source check found the quote gone from its page (lib/health/quotes.ts). */
  sourceChangedOn?: string;
}) {
  const status = claim.check.status === "confirmed" ? null : STATUS[claim.check.status];
  return (
    <Tag
      id={`claim-${claim.id}`}
      className="scroll-mt-24 target:rounded target:bg-yellow-100 dark:target:bg-yellow-950"
    >
      {claim.text}
      {claim.basis && <span className="text-muted-foreground"> Basis: {claim.basis}.</span>}{" "}
      <TagChip tag={claim.tag} className="align-[1px]" />
      {status && (
        <span className={`ml-1.5 text-xs ${status.className}`}>
          ({status.label}
          {claim.check.note ? `: ${claim.check.note}` : ""})
        </span>
      )}
      {sourceChangedOn && (
        <span
          className="ml-1.5 rounded bg-amber-100 px-1 text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-200"
          title={`On ${sourceChangedOn}, the quoted words were no longer on the source page. Check the source before relying on this.`}
        >
          source changed since checked
        </span>
      )}
      {claim.sources.length > 0 && (
        <details className="group mt-1 text-xs [&:not([open])]:inline [&:not([open])]:ml-1.5">
          <summary className="inline cursor-pointer list-none rounded text-muted-foreground underline decoration-dotted underline-offset-2 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
            {claim.sources.length === 1 ? "1 source" : `${claim.sources.length} sources`}
          </summary>
          <ul className="mt-1 space-y-1.5 border-l-2 border-border pl-3">
            {claim.sources.map((s, i) => (
              <li key={`${i}-${s.url}`}>
                <a
                  href={quoteLink(s.url, s.quote)}
                  title="Opens the source at this quote"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-foreground underline underline-offset-2 break-words"
                >
                  {s.title}
                </a>{" "}
                <span className="text-muted-foreground">(retrieved {s.retrievedAt})</span>
                {s.quote.trim() && (
                  <blockquote className="mt-0.5 text-muted-foreground italic">“{s.quote.trim()}”</blockquote>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </Tag>
  );
}

export function ClaimList({ claims, className }: { claims: Claim[]; className?: string }) {
  if (claims.length === 0) return null;
  return (
    <ul className={className ?? "list-disc space-y-2 pl-5 marker:text-muted-foreground"}>
      {claims.map((c) => (
        <li key={c.id}>
          <ClaimText claim={c} />
        </li>
      ))}
    </ul>
  );
}

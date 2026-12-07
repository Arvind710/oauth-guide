"use client";

import { MIN_REPORTS } from "@/lib/lab/timing";
import { ExternalLink } from "lucide-react";
import { TagChip } from "@/components/guide/tag-chip";
import { askProviderDraft, contactFor, officialPages, TAG_KEY, tagCounts, timeBasisCounts } from "@/lib/lab/evidence";
import { REPO_URL } from "@/lib/site";
import { Block } from "./artifacts";
import { useLab } from "./lab-context";

const ext = { target: "_blank", rel: "noopener noreferrer" } as const;

/** What to do when the guide doesn't answer it: where to ask the provider, and a ready question. */
export function AskProvider() {
  const { guide, filled } = useLab();
  const contact = contactFor(guide);
  return (
    <section id="ask-provider" aria-labelledby="ask-provider-h" className="scroll-mt-40">
      <h2 id="ask-provider-h" className="text-xl font-semibold">
        If you need to ask {guide.provider}
      </h2>
      <p className="max-w-prose text-sm text-muted-foreground">
        Try the copilot first: it answers from this guide, and can research a question the guide doesn&apos;t cover. If
        you still need {guide.provider}, here is where to ask and a question ready to send.
      </p>
      <p className="mt-3 max-w-prose text-sm">{contact.note}</p>
      {contact.channels.length > 0 && (
        <ul className="mt-3 max-w-prose space-y-2 text-sm">
          {contact.channels.map((c) => (
            <li key={c.url}>
              <a
                href={c.url}
                {...ext}
                className="inline-flex items-center gap-1 font-medium underline underline-offset-2"
              >
                {c.label}
                <ExternalLink className="size-3" aria-hidden="true" />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
              <span className="block text-muted-foreground">{c.use}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 max-w-3xl">
        <Block a={askProviderDraft(guide, filled)} />
      </div>
    </section>
  );
}

/** How the guide was made and checked, what the tags mean, how times were set, and every official page it uses. */
export function HowWeKnow() {
  const { guide } = useLab();
  const counts = tagCounts(guide);
  const times = timeBasisCounts(guide);
  const pages = officialPages(guide);
  const steps = times.measured + times.source + times.estimate;
  const untried = guide.phases.flatMap((p) => p.steps).filter((s) => s.notTried).length;
  return (
    <section id="how-we-know" aria-labelledby="how-we-know-h" className="scroll-mt-40">
      <h2 id="how-we-know-h" className="text-xl font-semibold">
        How we know this
      </h2>
      <div className="mt-2 max-w-prose space-y-3 text-sm">
        {guide.testedHandsOn ? (
          <p>
            The setup steps were done end to end in {guide.provider}&apos;s console on {fmtDate(guide.lastReviewed)}: an
            agent drove the browser and a person did the sign-ins, any terms, the client secret and the consent screen.
            Nothing was submitted for review, so {untried} step{untried === 1 ? "" : "s"} that the run didn&apos;t do
            (launch, review and the like) come from {guide.provider}&apos;s documentation and developer reports, and are
            marked &ldquo;Not tried by us&rdquo; with the reason.
          </p>
        ) : (
          <p>
            Our research agent wrote this guide on {fmtDate(guide.lastReviewed)} from {guide.provider}&apos;s
            documentation and developer reports. A second, stronger model then checked every claim against the quote it
            cites, and corrected or marked as uncertain what the quote didn&apos;t support. Nobody tried these steps in{" "}
            {guide.provider}&apos;s console.
          </p>
        )}

        <div>
          <h3 className="font-semibold">What the tags mean</h3>
          <p className="text-muted-foreground">
            Every fact in a step&apos;s Evidence has a tag; open it to see the quote and the page it came from. This
            guide has {counts.total} facts:{" "}
            {TAG_KEY.filter((t) => counts.byTag[t.tag])
              .map((t) => `${counts.byTag[t.tag]} ${t.name.toLowerCase()}`)
              .join(", ")}
            . When the last check is over a week old, opening this guide has the quoted pages re-read; a fact whose
            quote has gone is marked &ldquo;source changed&rdquo;.
          </p>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
            {TAG_KEY.map((t) => (
              <div key={t.tag} className="contents">
                <dt className="pt-0.5">
                  <TagChip tag={t.tag} />
                </dt>
                <dd>
                  <span className="font-medium">{t.name}.</span> {t.means}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <div>
          <h3 className="font-semibold">How the times were set</h3>
          <p className="text-muted-foreground">
            Of the guide&apos;s {steps} steps (all answers),{" "}
            {listOf(
              [
                [times.measured, "were timed in our run"],
                [times.source, `take their time from ${guide.provider}'s pages or developer reports`],
                [times.estimate, "are our estimates"],
              ].flatMap(([n, what]) => (n ? [`${n} ${what}`] : [])),
            )}
            . Each step says which, and why, when you open it.
          </p>
          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-muted-foreground">
            {times.measured > 0 && (
              <li>
                <span className="text-foreground">Measured</span>: timed while an agent did the step in the console.
                Yours may differ if you type by hand.
              </li>
            )}
            <li>
              <span className="text-foreground">From the source</span>: a cited page states the time, such as a review
              that &ldquo;can take up to 10 days&rdquo;. Waiting times are always ranges.
            </li>
            <li>
              <span className="text-foreground">Estimate</span>: no source gives a time, so the guide judges it from the
              kind of work, such as a short web form or a policy page to write, and says what it rests on.
            </li>
          </ul>
          <p className="mt-1.5 text-muted-foreground">
            The figures at the top add up the steps for your answers, and are marked &ldquo;estimate&rdquo; when
            estimates make up most of the time.
          </p>
          <p className="mt-1.5 text-muted-foreground">
            When you tick a step done, it asks how long it took you compared with our figure. Once {MIN_REPORTS}{" "}
            developers have answered, the step shows what they reported next to ours, and we use the reports to correct
            the estimates. Only the counts are kept: no text, nothing that identifies you.
          </p>
        </div>

        {guide.testedHandsOn && (
          <div>
            <h3 className="font-semibold">How the guides were checked</h3>
            <p className="text-muted-foreground">
              50 facts from the library guides were checked by hand against their sources. Five were wrong as published,
              mostly because a provider had rewritten its docs; all five, and similar facts in every guide, were fixed.{" "}
              <a href={`${REPO_URL}/blob/main/docs/verification.md`} {...ext} className="underline underline-offset-2">
                See every check and correction
              </a>
              .
            </p>
          </div>
        )}

        {pages.length > 0 && (
          <details>
            <summary className="cursor-pointer font-semibold">
              {guide.provider}&apos;s pages this guide uses ({pages.length})
            </summary>
            <p className="mt-1 text-muted-foreground">
              Every official page quoted in this guide, most used first. If a page you rely on isn&apos;t here, the
              guide didn&apos;t use it.
            </p>
            <ul className="mt-2 space-y-1">
              {pages.map((p) => (
                <li key={p.url}>
                  <a href={p.url} {...ext} className="underline underline-offset-2">
                    {p.title}
                  </a>{" "}
                  <span className="text-xs text-muted-foreground">
                    {new URL(p.url).host} · {p.claims} {p.claims === 1 ? "fact" : "facts"}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </section>
  );
}

/** "a", "a and b", "a, b and c". */
const listOf = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

const fmtDate = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

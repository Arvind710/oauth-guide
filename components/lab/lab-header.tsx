"use client";

import { ArrowDown, BadgeCheck, MessageCircleQuestion } from "lucide-react";
import { Button } from "@/components/ui/button";
import { mcpPath } from "@/lib/lab/mcp";
import { keyFigures } from "@/lib/lab/path";
import { AgentSetupMenu } from "./agent-setup-menu";
import { useLab } from "./lab-context";
import { LabShare } from "./lab-share";
import { AppLogo } from "@/components/app-logo";

const shortDate = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${iso}T00:00:00Z`),
  );

/**
 * The top of the guide, built to be taken in at a glance: what it is and when
 * it was tested; the title and what you end up with; the three ways to use it
 * (copy, hand to an agent, ask); three figures for your answers; what you
 * need; and a link to where you are.
 */
export function LabHeader() {
  const { guide, choice, current, number, steps, goTo, setCopilotOpen } = useLab();
  const mcp = mcpPath(guide);
  const n = current ? number.get(current) : undefined;
  const started = current !== steps[0]?.id;
  const figures = keyFigures(guide, choice);
  return (
    <header>
      <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-2">
          <AppLogo product={guide.product} domain={guide.domain} size={22} />
          {guide.product} · {guide.provider} {guide.oauthVersion ? "OAuth 1.0a" : guide.noOAuthApp ? "API" : "OAuth"}
        </span>
        <span aria-hidden="true">·</span>
        <span className="inline-flex items-center gap-1">
          <BadgeCheck className="size-4 text-emerald-600" aria-hidden="true" />
          {guide.testedHandsOn ? "Tested in" : "Checked against"} {guide.provider}&apos;s{" "}
          {guide.testedHandsOn ? "console" : "docs"}, {shortDate(guide.lastReviewed)}
        </span>
      </p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-balance">
        {guide.headline ?? `${guide.product}: from zero to an approved OAuth app`}
      </h1>
      {guide.tagline && <p className="mt-3 max-w-2xl text-lg leading-snug text-muted-foreground">{guide.tagline}</p>}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <LabShare />
        <AgentSetupMenu />
        <Button type="button" size="sm" variant="outline" onClick={() => setCopilotOpen(true)}>
          <MessageCircleQuestion aria-hidden="true" /> Ask a question
        </Button>
      </div>
      <dl className="mt-6 grid gap-3 sm:grid-cols-3" aria-label="For your answers">
        {figures.map((f) => (
          <div key={f.note} className="rounded-lg border p-3" title={f.exact}>
            <dt className="flex flex-wrap items-baseline gap-x-2 text-lg font-semibold tabular-nums">
              {f.value}
              {f.estimate && (
                <span
                  className="rounded border border-dashed px-1 text-[11px] font-normal text-muted-foreground"
                  title="Most of this time is estimated: no source states it and it wasn't measured. Each step shows its basis."
                >
                  estimate
                </span>
              )}
            </dt>
            <dd className="text-sm text-muted-foreground">{f.note}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-5 max-w-prose leading-relaxed">{guide.intro}</p>
      {mcp && (
        <aside aria-label="Another path" className="mt-4 max-w-prose rounded-md border bg-muted/40 p-4 text-sm">
          <p className="font-medium">{mcp.title}</p>
          <p className="mt-1 leading-relaxed text-muted-foreground">{mcp.body}</p>
          <ul className="mt-2 list-disc space-y-0.5 pl-5 text-muted-foreground">
            {mcp.caveats.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <a
            href={mcp.source}
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-block underline underline-offset-2"
          >
            The metadata we read
          </a>
        </aside>
      )}
      {started && current && n && (
        <button
          type="button"
          onClick={() => goTo(current)}
          className="mt-3 inline-flex items-center gap-1 text-sm font-medium underline underline-offset-2"
        >
          <ArrowDown className="size-4" aria-hidden="true" />
          Continue at step {n}
        </button>
      )}
    </header>
  );
}

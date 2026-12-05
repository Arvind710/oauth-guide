import { FileText, MessageSquare } from "lucide-react";
import Link from "next/link";
import { CopyButton } from "@/components/site/copy-button";
import type { GuideSource } from "@/lib/guides";
import { PARTIAL_BANNER, TAG_LABEL } from "@/lib/render/labels";
import type { Guide, Tag } from "@/lib/schema/guide";
import { guidePath } from "@/lib/site";
import { RegenerateButton } from "./regenerate-button";
import { SECTIONS, SectionShell } from "./sections";
import { TagChip } from "./tag-chip";

const SOURCE_BADGE: Record<GuideSource, { label: string; title: string }> = {
  library: { label: "Reviewed", title: "Generated, then checked by a person against hands-on evidence." },
  live: { label: "Generated", title: "Researched and self-checked by the agent; not reviewed by a person." },
  sample: {
    label: "Sample",
    title: "A recorded agent run, shown so the site works without setup; not reviewed by a person.",
  },
};

function tailoredFor(g: Guide): string {
  const i = g.inputs;
  const parts = [
    `audience: ${i.audience ?? "all stages"}`,
    `account: ${i.accountType ?? "not stated"}`,
    `restricted data on your servers: ${i.dataOnServers === undefined ? "not stated" : i.dataOnServers ? "yes" : "no"}`,
  ];
  if (i.useCase) parts.push(`use case: “${i.useCase}”`);
  return parts.join(" · ");
}

/**
 * The guide page (A7, architecture §3): table of contents | guide | copilot.
 * Collapses to one column below `lg`; the copilot column only appears at `xl`.
 */
export function GuideView({
  guide,
  source,
  siteUrl,
  permalink,
  isLatest,
}: {
  guide: Guide;
  source: GuideSource;
  siteUrl: string;
  /** True when this page is the version permalink. */
  permalink: boolean;
  isLatest: boolean;
}) {
  const sections = SECTIONS.filter((s) => s.show(guide));
  const versionUrl = `${siteUrl}${guidePath(guide.slug, guide.version)}`;
  const latestUrl = `${siteUrl}${guidePath(guide.slug)}`;
  const badge = SOURCE_BADGE[source];
  const inputs = { ...guide.inputs, assumedDefaults: undefined };

  return (
    <div className="mx-auto grid w-full max-w-[90rem] gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[13rem_minmax(0,1fr)] xl:grid-cols-[13rem_minmax(0,1fr)_17rem]">
      <nav aria-label="On this page" className="hidden lg:block">
        <div className="sticky top-20 space-y-1 text-sm">
          <p className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">On this page</p>
          <ul className="space-y-1">
            {sections.map((s) => (
              <li key={s.id}>
                <a
                  href={`#${s.id}`}
                  className="block rounded px-2 py-1 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:bg-muted focus-visible:text-foreground"
                >
                  {s.title}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </nav>

      <article className="min-w-0">
        <header className="space-y-3 border-b pb-6">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span title={badge.title} className="rounded-full border px-2 py-0.5 font-medium">
              {badge.label}
            </span>
            <span className="text-muted-foreground">
              {guide.resolved.provider} · {guide.resolved.devDomain} · Pattern {guide.pattern} · Generated{" "}
              <time dateTime={guide.meta.generatedAt}>{guide.meta.generatedAt.slice(0, 10)}</time>
            </span>
          </div>
          <h1 className="text-3xl font-semibold tracking-tight text-balance">
            {guide.resolved.product}: the path to an approved OAuth app
          </h1>
          {guide.meta.partial && (
            <p
              role="alert"
              className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100"
            >
              <strong>Incomplete.</strong> {PARTIAL_BANNER}
            </p>
          )}
          {guide.resolved.assumption && (
            <p className="text-sm">
              <strong>Assumed:</strong> {guide.resolved.assumption}
              {guide.resolved.alternatives.length > 0 && (
                <>
                  {" "}
                  Did you mean{" "}
                  {guide.resolved.alternatives.map((a, i) => (
                    <span key={a.query}>
                      {i > 0 && " or "}
                      <Link href={`/?q=${encodeURIComponent(a.query)}`} className="underline underline-offset-2">
                        {a.label}
                      </Link>
                    </span>
                  ))}
                  ?
                </>
              )}
            </p>
          )}
          {permalink && !isLatest && (
            <p className="rounded-lg border bg-muted/40 p-3 text-sm">
              You are viewing an earlier version ({guide.version}).{" "}
              <Link href={guidePath(guide.slug)} className="underline underline-offset-2">
                See the latest guide
              </Link>
              .
            </p>
          )}
          <p className="text-sm text-muted-foreground">Tailored for {tailoredFor(guide)}.</p>
          {guide.inputs.assumedDefaults.length > 0 && (
            <ul className="list-disc pl-5 text-xs text-muted-foreground">
              {guide.inputs.assumedDefaults.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <CopyButton label="Copy link" text={permalink ? versionUrl : latestUrl} />
            <CopyButton
              label="Copy as Markdown"
              fetchUrl={`/guides/${guide.slug}.md${permalink ? `?v=${guide.version}` : ""}`}
            />
            <a
              href={`/guides/${guide.slug}.md${permalink ? `?v=${guide.version}` : ""}`}
              className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
            >
              <FileText aria-hidden="true" className="size-4" /> View Markdown
            </a>
            {source !== "library" && <RegenerateButton query={guide.resolved.product} inputs={inputs} />}
          </div>
          <details className="text-xs text-muted-foreground">
            <summary className="cursor-pointer">What the evidence tags mean</summary>
            <ul className="mt-2 grid gap-1 sm:grid-cols-2">
              {(Object.entries(TAG_LABEL) as [Tag, string][]).map(([t, l]) => (
                <li key={t} className="flex items-center gap-2">
                  <TagChip tag={t} /> {l}
                </li>
              ))}
            </ul>
          </details>
        </header>

        <div className="mt-8 space-y-10">
          {sections.map(({ id, title, Component }) => (
            <SectionShell key={id} id={id} title={title}>
              <Component guide={guide} guideUrl={permalink ? versionUrl : latestUrl} feedback />
            </SectionShell>
          ))}
        </div>

        <footer className="mt-12 border-t pt-4 text-xs text-muted-foreground">
          Version{" "}
          <Link href={guidePath(guide.slug, guide.version)} className="font-mono underline underline-offset-2">
            {guide.version}
          </Link>{" "}
          · {guide.meta.sourcesRead} sources read · Models: {Object.values(guide.meta.models).join(", ") || "n/a"}
        </footer>
      </article>

      <aside aria-label="Guide copilot" className="hidden xl:block">
        <div className="sticky top-20 rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
          <p className="flex items-center gap-2 font-medium text-foreground">
            <MessageSquare aria-hidden="true" className="size-4" /> Guide copilot
          </p>
          <p className="mt-2">
            Coming next: tell it where you are and it highlights your next step, answers from this guide&apos;s claims
            and drafts notes for you.
          </p>
        </div>
      </aside>
    </div>
  );
}

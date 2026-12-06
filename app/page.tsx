import { ChevronDown } from "lucide-react";
import { Suspense } from "react";
import { ErrorLookup } from "@/components/home/error-lookup";
import { GeneratedList } from "@/components/home/generated-list";
import { OpenFromHash } from "@/components/home/open-from-hash";
import { OAuthPrimer } from "@/components/home/oauth-primer";
import { SearchForm } from "@/components/home/search-form";
import { TestedGuides } from "@/components/home/tested-guides";
import { testedCards } from "@/lib/guides";

function Section({ id, title, why, children }: { id: string; title: string; why: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-20 space-y-4">
      <div>
        <h2 id={`${id}-h`} className="text-xl font-semibold tracking-tight">
          {title}
        </h2>
        <p className="mt-1 max-w-prose text-muted-foreground">{why}</p>
      </div>
      {children}
    </section>
  );
}

/** A part you open when you need it: one line until then (as the guides' details fold). */
function Fold({ id, title, why, children }: { id: string; title: string; why: string; children: React.ReactNode }) {
  return (
    <details id={id} className="group scroll-mt-20 rounded-lg border">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 [&::-webkit-details-marker]:hidden">
        <span>
          <span className="block font-semibold">{title}</span>
          <span className="block text-sm text-muted-foreground">{why}</span>
        </span>
        <ChevronDown className="size-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="border-t p-4">{children}</div>
    </details>
  );
}

/** The cards' own rounding (aboutMinutes): 5-minute steps below 50 min, whole hours above. */
const rounded = (m: number) =>
  m < 50
    ? `${Math.max(5, Math.round(m / 5) * 5)} min`
    : `${Math.round(m / 60)} hour${Math.round(m / 60) === 1 ? "" : "s"}`;

export default function Home() {
  const cards = testedCards();
  const mids = cards.map((c) => (c.firstMin[0] + c.firstMin[1]) / 2);
  const [lo, hi] = [rounded(Math.min(...mids)), rounded(Math.max(...mids))];
  const figures = [
    { value: `${cards.length} apps`, note: "with a guide tested end to end in the provider's console" },
    {
      value: lo === hi ? `About ${lo}` : `${lo} to ${hi}`,
      note: "to a first working connection with one of them",
    },
    { value: "About 2 min", note: "to get a researched guide for any other app" },
  ];
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 space-y-14 px-4 py-12 sm:px-6">
      <header>
        <p className="text-sm text-muted-foreground">OAuth app setup guides for agent builders</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-balance sm:text-4xl">
          Let your users connect their accounts to your agent
        </h1>
        <p className="mt-3 max-w-2xl text-lg leading-snug text-muted-foreground">
          From zero to an approved OAuth app: every step with its time, who does it (you, your agent, the provider), and
          the fix for each known problem.
        </p>
        <dl className="mt-6 grid gap-3 sm:grid-cols-3" aria-label="At a glance">
          {figures.map((f) => (
            <div key={f.note} className="rounded-lg border p-3">
              <dt className="text-lg font-semibold tabular-nums">{f.value}</dt>
              <dd className="text-sm text-muted-foreground">{f.note}</dd>
            </div>
          ))}
        </dl>
      </header>

      <Section
        id="guides"
        title="Tested guides"
        why="Each was run end to end in the provider's console. Answer two or three questions and the guide keeps only the steps you need."
      >
        <TestedGuides cards={cards} />
      </Section>

      <Section
        id="new"
        title="Need a different app?"
        why="Name it and a research agent writes a guide from the provider's docs and developer reports, then checks every claim against its source. It isn't tested by hand, and says so."
      >
        <Suspense fallback={<div className="h-11 animate-pulse rounded-md bg-muted" />}>
          <SearchForm />
        </Suspense>
      </Section>

      <Section
        id="generated"
        title="Made by the research agent"
        why="Guides other people asked for, newest first. Kept apart from the tested guides above."
      >
        <Suspense fallback={<p className="text-sm text-muted-foreground">Loading guides…</p>}>
          <GeneratedList />
        </Suspense>
      </Section>

      <div className="space-y-3">
        <Fold id="errors" title="Stuck on an error?" why="Paste it and get the fix from the guide that covers it.">
          <ErrorLookup />
        </Fold>
        <Fold
          id="primer"
          title="New to OAuth apps? How they work, in one minute"
          why="Who registers the app, who decides who may use it, and what your users see."
        >
          <OAuthPrimer />
        </Fold>
        <OpenFromHash />
      </div>
    </main>
  );
}

import { Suspense } from "react";
import { ErrorLookup } from "@/components/home/error-lookup";
import { GuideList } from "@/components/home/guide-list";
import { OAuthPrimer } from "@/components/home/oauth-primer";
import { SearchForm } from "@/components/home/search-form";

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-4">
      <h2 id={id} className="text-lg font-semibold tracking-tight">
        {title}
      </h2>
      {children}
    </section>
  );
}

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-14 px-4 py-14 sm:px-6">
      <div className="space-y-5">
        <h1 className="text-4xl font-semibold tracking-tight text-balance">
          Know the path to an approved OAuth app before you build
        </h1>
        <p className="text-lg text-muted-foreground">
          Whether review applies, how long it takes, what it costs and what blocks it, for testers, your own
          organisation and public launch. Every claim shows its evidence.
        </p>
        <Suspense fallback={<div className="h-11 animate-pulse rounded-md bg-muted" />}>
          <SearchForm />
        </Suspense>
      </div>

      <Section id="guides" title="Guides">
        <Suspense fallback={<p className="text-sm text-muted-foreground">Loading guides…</p>}>
          <GuideList />
        </Suspense>
      </Section>

      <Section id="errors" title="Stuck on an error?">
        <ErrorLookup />
      </Section>

      <Section id="primer" title="How OAuth apps work, in one minute">
        <OAuthPrimer />
      </Section>
    </main>
  );
}

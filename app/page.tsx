import Link from "next/link";
import { Suspense } from "react";
import { GeneratedList } from "@/components/home/generated-list";
import { SearchForm } from "@/components/home/search-form";
import { TestedGuides } from "@/components/home/tested-guides";
import { testedCards } from "@/lib/guides";
import { AppLogo } from "@/components/app-logo";

export default function Home() {
  const cards = testedCards();
  return (
    <main className="flex-1">
      <section className="border-b">
        <div className="mx-auto max-w-3xl px-4 pt-20 pb-16 text-center sm:px-6">
          <h1 className="text-4xl font-bold tracking-tight text-balance sm:text-5xl">
            Get your agent&apos;s OAuth app set up and approved
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-pretty text-muted-foreground">
            Step-by-step guides from zero to an approved OAuth app: how long it takes, who does each step, and the fix
            for every known problem.
          </p>
          <div className="mx-auto mt-8 max-w-xl text-left">
            <Suspense fallback={<div className="h-11 animate-pulse rounded-md bg-muted" />}>
              <SearchForm />
            </Suspense>
          </div>
          <p className="mt-6 text-sm text-muted-foreground">
            Tested step by step:{" "}
            {cards.map((c, i) => (
              <span key={c.slug}>
                {i > 0 && " · "}
                <Link
                  href={`/guides/${c.slug}`}
                  className="font-medium text-foreground underline-offset-2 hover:underline"
                >
                  <AppLogo product={c.product} domain={c.domain} size={16} className="mr-1 align-[-3px]" />
                  {c.product.replace(/ Admin API$/, "")}
                </Link>
              </span>
            ))}
          </p>
        </div>
      </section>

      <div className="mx-auto w-full max-w-6xl space-y-20 px-4 py-16 sm:px-6">
        <section id="guides" aria-labelledby="guides-h" className="scroll-mt-20">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h2 id="guides-h" className="text-2xl font-semibold tracking-tight">
              Tested step by step
            </h2>
            <p className="text-sm text-muted-foreground">Each run end to end in the provider&apos;s console</p>
          </div>
          <div className="mt-6">
            <TestedGuides cards={cards} />
          </div>
        </section>

        <section id="generated" aria-labelledby="generated-h" className="scroll-mt-20">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h2 id="generated-h" className="text-2xl font-semibold tracking-tight">
              Researched by AI, not tested
            </h2>
            <p className="text-sm text-muted-foreground">
              Written by our research agent from the provider&apos;s docs and developer reports
            </p>
          </div>
          <div className="mt-6">
            <Suspense fallback={<p className="text-sm text-muted-foreground">Loading guides…</p>}>
              <GeneratedList />
            </Suspense>
          </div>
        </section>
      </div>
    </main>
  );
}

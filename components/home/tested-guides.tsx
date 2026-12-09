import { ArrowRight, BadgeCheck } from "lucide-react";
import Link from "next/link";
import type { TestedCard } from "@/lib/guides";
import { AppLogo } from "@/components/app-logo";

/** One tile per tested guide: the app, two figures for the default answers, and that it was tested. */
export function TestedGuides({ cards }: { cards: TestedCard[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((c) => {
        const [first, launch] = c.figures;
        return (
          <li key={c.slug}>
            <Link
              href={`/guides/${c.slug}`}
              className="group flex h-full flex-col rounded-xl border bg-card p-5 transition-colors hover:border-foreground/30 focus-visible:outline-2 focus-visible:outline-ring"
            >
              <AppLogo product={c.product} domain={c.domain} size={40} boxed className="mb-3" />
              <span className="flex items-center justify-between gap-2">
                <span className="text-xl font-semibold tracking-tight">{c.product.replace(/ Admin API$/, "")}</span>
                <ArrowRight
                  className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </span>
              <span className="mt-1 text-sm text-muted-foreground">{c.headline}</span>
              <span className="mt-auto space-y-0.5 pt-5 text-sm">
                <span className="block" title={first.exact}>
                  <span className="font-medium">{first.value}</span>{" "}
                  <span className="text-muted-foreground">to connect</span>
                </span>
                <span className="block" title={launch.exact}>
                  <span className="font-medium">{launch.value}</span>{" "}
                  <span className="text-muted-foreground">
                    {/review/i.test(launch.value) ? "to start" : "to launch publicly"}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1 pt-2 text-xs text-muted-foreground">
                  <BadgeCheck className="size-3.5 text-emerald-600" aria-hidden="true" />
                  Tested in {c.provider}&apos;s console
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

import { BadgeCheck } from "lucide-react";
import Link from "next/link";
import type { TestedCard } from "@/lib/guides";

const shortDate = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${iso}T00:00:00Z`),
  );

/** One card per tested library guide: what it gets you, when it was tested, and two figures for the default answers. */
export function TestedGuides({ cards }: { cards: TestedCard[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {cards.map((c) => {
        const [first, launch] = c.figures;
        return (
          <li key={c.slug}>
            <Link
              href={`/guides/${c.slug}`}
              className="group flex h-full flex-col rounded-lg border p-4 hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-2 focus-visible:outline-ring"
            >
              <span className="text-sm text-muted-foreground">
                {c.product} · {c.provider} OAuth
              </span>
              <span className="mt-1 text-lg leading-snug font-semibold group-hover:underline group-hover:underline-offset-2">
                {c.headline}
              </span>
              <span className="mt-1 inline-flex items-center gap-1 text-sm text-muted-foreground">
                <BadgeCheck className="size-4 text-emerald-600" aria-hidden="true" />
                {c.testedHandsOn ? "Tested in" : "Checked against"} {c.provider}&apos;s{" "}
                {c.testedHandsOn ? "console" : "docs"}, {shortDate(c.lastReviewed)}
              </span>
              <span className="mt-4 grid grid-cols-2 gap-3 border-t pt-3 text-sm">
                {[first, launch].map((f) => (
                  <span key={f.note} title={f.exact}>
                    <span className="block font-semibold tabular-nums">{f.value}</span>
                    <span className="block text-muted-foreground">{f.note}</span>
                  </span>
                ))}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

import Link from "next/link";
import { connection } from "next/server";
import { generatedGuides } from "@/lib/guides";

const SHOWN = 5;

function Row({ g }: { g: Awaited<ReturnType<typeof generatedGuides>>[number] }) {
  return (
    <li>
      <Link
        href={`/guides/${g.slug}`}
        className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 rounded-md px-3 py-2 hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span>
          <span className="font-medium">{g.product}</span>
          <span className="text-muted-foreground"> · {g.provider}</span>
        </span>
        <span className="text-xs text-muted-foreground">
          {g.source === "sample" ? "Sample" : "Researched"} {g.generatedAt.slice(0, 10)}
        </span>
      </Link>
    </li>
  );
}

/**
 * Guides the research agent made for other apps, kept apart from the tested
 * library: newest first, five shown, the rest one click away.
 */
export async function GeneratedList() {
  await connection();
  const guides = await generatedGuides();
  if (guides.length === 0)
    return (
      <p className="text-sm text-muted-foreground">
        None yet: name an app at the top of the page and its guide appears here.
      </p>
    );
  const [shown, rest] = [guides.slice(0, SHOWN), guides.slice(SHOWN)];
  return (
    <div className="rounded-xl border">
      <ul className="divide-y">
        {shown.map((g) => (
          <Row key={g.slug} g={g} />
        ))}
      </ul>
      {rest.length > 0 && (
        <details className="border-t">
          <summary className="cursor-pointer px-3 py-2 text-sm font-medium hover:underline">
            Show all {guides.length}
          </summary>
          <ul className="divide-y border-t">
            {rest.map((g) => (
              <Row key={g.slug} g={g} />
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

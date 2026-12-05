import Link from "next/link";
import { connection } from "next/server";
import { listGuides } from "@/lib/guides";

const LABEL = { library: "Reviewed", live: "Generated", sample: "Sample" } as const;

export async function GuideList() {
  await connection();
  const guides = await listGuides();
  if (guides.length === 0) return <p className="text-sm text-muted-foreground">No guides yet.</p>;
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {guides.map((g) => (
        <li key={g.slug}>
          <Link
            href={`/guides/${g.slug}`}
            className="flex items-center justify-between gap-2 rounded-lg border p-3 hover:bg-muted focus-visible:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
          >
            <span>
              <span className="font-medium">{g.product}</span>
              <span className="block text-xs text-muted-foreground">
                {g.provider} · {g.generatedAt.slice(0, 10)}
              </span>
            </span>
            <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">{LABEL[g.source]}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

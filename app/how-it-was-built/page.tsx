import type { Metadata } from "next";
import { MdInline, MdTable } from "@/components/built/md-inline";
import {
  REPO_URL,
  handsOnFindings,
  paragraph,
  pngSize,
  readDoc,
  section,
  tables,
  type Table,
} from "@/lib/built/markdown";

/**
 * "How this was built" (architecture §15): the process, hypothesis results,
 * hands-on evidence, the verification table and the live-evaluation results.
 * Everything is read from docs/ when the page is prerendered, so the page and the docs agree.
 */
export const metadata: Metadata = {
  title: "How this was built",
  description:
    "The product process, hypothesis results, hands-on console evidence, a 50-claim verification sample and a held-out live evaluation.",
};

const doc = (rel: string) => `${REPO_URL}/blob/main/docs/${rel}`;

function Section({
  id,
  title,
  source,
  children,
}: {
  id: string;
  title: string;
  source: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={id} className="scroll-mt-20 text-xl font-semibold tracking-tight">
          {title}
        </h2>
        <a
          href={doc(source)}
          className="text-sm text-muted-foreground underline underline-offset-2 hover:text-foreground"
        >
          Source: docs/{source}
        </a>
      </div>
      {children}
    </section>
  );
}

const pick = (t: Table, cols: number[]): Table => ({
  head: cols.map((c) => t.head[c]),
  rows: t.rows.map((r) => cols.map((c) => r[c] ?? "")),
});

/** Everything the page shows, read from docs/ once and cached with the build. */
async function loadPage() {
  "use cache";
  const product = readDoc("product.md");
  const decisions = tables(section(product, "Decision log"))[0];
  const hypotheses = tables(section(product, "9. Hypotheses"))[0];
  const results = tables(section(product, "10. Hands-on tests"))[1];
  const hypothesisRows: Table = {
    head: ["#", "Hypothesis", "Result", "Evidence"],
    rows: results.rows.map((r) => [r[0], hypotheses.rows.find((h) => h[0] === r[0])?.[1] ?? "", r[1], r[2]]),
  };

  const findings = handsOnFindings().map((f) => ({ ...f, size: f.image ? pngSize(f.image) : null }));

  const verification = readDoc("verification.md");
  const totals = tables(section(verification, "Totals"))[0];
  const readingVs4 = paragraph(section(verification, "Totals"), "Reading VS-4.");
  const sample = pick(tables(section(verification, "Sample"))[0], [0, 1, 2, 5, 6]);
  const siblings = tables(section(verification, "Sibling checks"))[0];

  const heldout = readDoc("eval-results/2026-12-06-heldout.md");
  const judged = tables(section(heldout, "Judged results"))[0];
  const gates = tables(section(heldout, "Automatic gates"))[0];
  const gateMiss = tables(section(heldout, "Gate miss"))[0];
  const copilot = readDoc("eval-results/2026-12-06-copilot.md");
  const copilotTotals = tables(copilot)[0];

  return {
    decisions,
    hypothesisRows,
    findings,
    totals,
    readingVs4,
    sample,
    siblings,
    judged,
    gates,
    gateMiss,
    copilotTotals,
  };
}

export default async function HowItWasBuilt() {
  const {
    decisions,
    hypothesisRows,
    findings,
    totals,
    readingVs4,
    sample,
    siblings,
    judged,
    gates,
    gateMiss,
    copilotTotals,
  } = await loadPage();
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 space-y-14 px-4 py-14 sm:px-6">
      <div className="max-w-3xl space-y-4">
        <h1 className="text-4xl font-semibold tracking-tight text-balance">How this was built</h1>
        <p className="text-lg text-muted-foreground">
          A product process in 16 steps, hands-on tests in four provider consoles, a fact-check of 50 library claims and
          a live evaluation on 8 apps kept back from tuning. Misses are reported as misses. Every table below is read
          from the repository&apos;s docs when the site is built.
        </p>
        <p className="text-muted-foreground">
          After review, the Gmail guide moved to a timeline format: three questions about your app, then only the steps
          you need, each with its time, who does it and the fix for each known problem, rebuilt from a hands-on run in
          Google&apos;s console. The other library guides are moving to it.
        </p>
      </div>

      <Section id="process" title="The process: 16 steps, each ending in a decision" source="product.md#decision-log">
        <p className="max-w-3xl text-sm text-muted-foreground">
          The steps run from context and goals through the developer journey, segments, hypotheses and hands-on tests to
          the solution and its measurement. The decisions that shaped the product:
        </p>
        <MdTable {...decisions} doc="product.md" caption="Decisions by process step" />
      </Section>

      <Section id="hypotheses" title="Hypotheses, tested in the consoles" source="product.md#10-hands-on-tests">
        <MdTable {...hypothesisRows} doc="product.md" caption="Hypothesis results" />
      </Section>

      <Section id="hands-on" title="Hands-on evidence" source="evidence/README.md">
        <p className="max-w-3xl text-sm text-muted-foreground">
          An agent drove each console in a browser; a person handled sign-ins, terms and account choice. Nothing was
          submitted for review, no consent was granted and no secret was recorded. Screenshots are cropped to remove
          account details.
        </p>
        <ul className="grid gap-6 sm:grid-cols-2">
          {findings.map((f) => {
            const size = f.size;
            return (
              <li key={f.id} className="space-y-2 rounded-md border p-3">
                {f.image && size ? (
                  // eslint-disable-next-line @next/next/no-img-element -- static, pre-sized evidence screenshots
                  <img
                    src={`/evidence/${f.image}`}
                    alt={`${f.id}: ${f.title}`}
                    width={size.width}
                    height={size.height}
                    loading="lazy"
                    decoding="async"
                    className="h-auto w-full rounded border bg-muted"
                  />
                ) : null}
                <p className="text-sm font-medium">
                  <a href={f.log} className="underline underline-offset-2">
                    {f.id}
                  </a>{" "}
                  · {f.provider} · <MdInline text={f.title} doc={`evidence/hands-on/${f.provider.toLowerCase()}.md`} />
                </p>
                <p className="text-sm text-muted-foreground">
                  <MdInline text={f.body} doc={`evidence/hands-on/${f.provider.toLowerCase()}.md`} />
                </p>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section id="verification" title="Verification: 50 library claims, checked by hand" source="verification.md">
        <MdTable {...totals} doc="verification.md" caption="Verification totals" />
        <p className="max-w-3xl text-sm text-muted-foreground">
          <MdInline text={readingVs4} doc="verification.md" />
        </p>
        <details className="rounded-md border">
          <summary className="cursor-pointer px-3 py-2 text-sm font-medium">
            All 50 claims: outcome and note ({sample.rows.filter((r) => r[3].includes("Corrected")).length} corrected)
          </summary>
          <div className="p-3">
            <MdTable {...sample} doc="verification.md" caption="Verification sample" />
          </div>
        </details>
        <h3 className="pt-2 font-medium">Sibling checks</h3>
        <MdTable {...siblings} doc="verification.md" caption="Sibling checks" />
      </Section>

      <Section
        id="evaluation"
        title="Live evaluation: 8 held-out apps, run once"
        source="eval-results/2026-12-06-heldout.md"
      >
        <p className="max-w-3xl text-sm text-muted-foreground">
          The answer key was written from official pages and committed before the run; the apps were never used for
          tuning. One gate was missed and is reported with its diagnosis and fix, not re-run.
        </p>
        <MdTable {...judged} doc="eval-results/2026-12-06-heldout.md" caption="Judged results" />
        <MdTable {...gates} doc="eval-results/2026-12-06-heldout.md" caption="Automatic gates" />
        <h3 className="pt-2 font-medium">The missed gate</h3>
        <MdTable {...gateMiss} doc="eval-results/2026-12-06-heldout.md" caption="Gate miss" />
        <h3 className="pt-2 font-medium">Copilot grounding check</h3>
        <MdTable {...copilotTotals} doc="eval-results/2026-12-06-copilot.md" caption="Copilot check" />
      </Section>
    </main>
  );
}

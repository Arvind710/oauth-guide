"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { ErrorHit } from "@/lib/error-lookup";

/** Paste a provider error, get the guide claims that explain it and how to recover (A23). */
export function ErrorLookup() {
  const [q, setQ] = useState("");
  const [state, setState] = useState<
    { status: "idle" } | { status: "busy" } | { status: "done"; hits: ErrorHit[] } | { status: "failed"; error: string }
  >({ status: "idle" });

  async function lookup(e: React.FormEvent) {
    e.preventDefault();
    setState({ status: "busy" });
    const res = await fetch(`/api/errors?q=${encodeURIComponent(q)}`).catch(() => null);
    const body = (await res?.json().catch(() => null)) as { hits?: ErrorHit[]; error?: string } | null;
    if (res?.ok && body?.hits) setState({ status: "done", hits: body.hits });
    else setState({ status: "failed", error: body?.error ?? "Lookup failed." });
  }

  return (
    <div className="space-y-3">
      <form onSubmit={lookup} className="space-y-2">
        <label htmlFor="error-q" className="text-sm font-medium">
          Paste the error you got
        </label>
        <textarea
          id="error-q"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          maxLength={1000}
          rows={3}
          placeholder="e.g. Error 403: access_denied"
          className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-sm focus-visible:outline-2 focus-visible:outline-ring"
        />
        <Button type="submit" variant="outline" disabled={state.status === "busy" || q.trim() === ""}>
          {state.status === "busy" ? "Looking up…" : "Look it up"}
        </Button>
      </form>
      <div aria-live="polite">
        {state.status === "failed" && <p className="text-sm text-destructive">{state.error}</p>}
        {state.status === "done" &&
          (state.hits.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No guide explains this error yet. Generate a guide for the app: its Blockers section lists the errors it
              found.
            </p>
          ) : (
            <ul className="space-y-3">
              {state.hits.map((h) => (
                <li key={`${h.slug}-${h.claimId}`} className="rounded-lg border p-3 text-sm">
                  <p className="text-xs text-muted-foreground">
                    {h.product} · <code className="font-mono">{h.error}</code>
                    {!h.exact && ` · close match`}
                  </p>
                  <p className="mt-1">{h.explanation}</p>
                  {h.recovery.length > 0 && (
                    <ul className="mt-1 list-disc pl-5 text-muted-foreground">
                      {h.recovery.map((r) => (
                        <li key={r}>{r}</li>
                      ))}
                    </ul>
                  )}
                  <Link href={h.href} className="mt-1 inline-block underline underline-offset-2">
                    Open in the {h.product} guide
                  </Link>
                </li>
              ))}
            </ul>
          ))}
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Inputs } from "@/lib/schema/guide";

/**
 * What a developer can do when a run stops (EC-B15, EC-G…): the reason, a
 * "did you mean" for names the agent couldn't place, and a new run from the
 * same page: the same query, or a different name or docs URL. Nothing is
 * charged to the developer; a new run counts against the same hourly limit.
 */
export function RunRecovery({
  query,
  inputs,
  stage,
  message,
  suggestions = [],
  notFound,
}: {
  query: string;
  inputs: Partial<Inputs>;
  stage: string;
  message: string;
  suggestions?: { label: string; query: string }[];
  notFound: boolean;
}) {
  const router = useRouter();
  const [text, setText] = useState(query);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start(q: string) {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/runs", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      // The developer's own answers only; defaults are filled in again by the run.
      body: JSON.stringify({ query: q, inputs: { ...inputs, assumedDefaults: undefined } }),
    }).catch(() => null);
    const body = (await res?.json().catch(() => null)) as { url?: string; error?: string } | null;
    if (res?.ok && body?.url) router.push(body.url);
    else {
      setError(body?.error ?? "Couldn't start a new run. Check your connection and try again.");
      setBusy(false);
    }
  }

  return (
    <section
      aria-labelledby="run-stopped"
      className="space-y-4 rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm"
    >
      <div>
        <h2 id="run-stopped" className="font-medium">
          {notFound ? "We couldn't tell which app you meant" : `The run stopped while ${stage}`}
        </h2>
        <p className="mt-1 text-muted-foreground">{message}</p>
      </div>

      {suggestions.length > 0 && (
        <div>
          <p className="font-medium">Did you mean</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {suggestions.map((s) => (
              <Button key={s.query} variant="outline" size="sm" disabled={busy} onClick={() => start(s.query)}>
                {s.label}
              </Button>
            ))}
          </div>
        </div>
      )}

      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) void start(text.trim());
        }}
      >
        <label htmlFor="run-retry" className="block font-medium">
          {notFound ? "Try the product's full name or its developer-docs URL" : "Try again"}
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            id="run-retry"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="e.g. Calendly or developer.calendly.com"
            className="sm:flex-1"
            maxLength={200}
          />
          <Button type="submit" disabled={busy || !text.trim()}>
            {busy ? "Starting…" : text.trim() === query ? "Try again" : "Get the guide"}
          </Button>
        </div>
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
      </form>

      <p className="text-muted-foreground">
        Or{" "}
        <Link href="/" className="underline underline-offset-2">
          go back to the home page
        </Link>{" "}
        to browse the tested guides.
      </p>
    </section>
  );
}

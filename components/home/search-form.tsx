"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/**
 * Search box (A9): an app name or developer-docs URL. No questions up front:
 * a guide covers every audience, and its page asks who will connect and which
 * scopes, then keeps only the steps that apply. One guide per app also means
 * a repeat search opens the cached guide at once.
 */
export function SearchForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [query, setQuery] = useState(params.get("q") ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Next.js keeps this page alive (hidden) after navigating to a run, and the browser may restore it
  // from its back/forward cache: either way, come back to an empty box and "Get the guide", not the
  // last query stuck on "Starting…".
  useEffect(() => {
    const reset = () => {
      setBusy(false);
      setQuery("");
      setError(null);
    };
    const onShow = (e: PageTransitionEvent) => e.persisted && reset();
    window.addEventListener("pageshow", onShow);
    return () => {
      window.removeEventListener("pageshow", onShow);
      reset();
    };
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/runs", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ query, inputs: {} }),
    }).catch(() => null);
    const body = (await res?.json().catch(() => null)) as { url?: string; error?: string } | null;
    if (res?.ok && body?.url) router.push(body.url);
    else {
      setError(
        res?.status === 503
          ? "Live generation isn't configured on this deployment. Browse the guides below instead."
          : (body?.error ?? "Couldn't start the run."),
      );
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3" aria-describedby="search-help">
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Name an app, e.g. Asana, or paste its docs URL"
          aria-label="App name or developer-docs URL"
          maxLength={200}
          className="h-11 text-base"
        />
        <Button type="submit" size="lg" className="h-11" disabled={busy || query.trim() === ""}>
          {busy ? "Starting…" : "Get the guide"}
        </Button>
      </div>
      <p id="search-help" className="text-xs text-muted-foreground">
        Takes 2 to 4 minutes for a new app; a guide made for the same app in the last 7 days opens at once.
      </p>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}

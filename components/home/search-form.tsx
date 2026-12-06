"use client";

import { ChevronDown } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Audience = "" | "testing" | "private" | "public";
type Account = "" | "personal" | "company" | "enterprise";
type Data = "" | "yes" | "no";

const selectClass =
  "h-9 w-full rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-2 focus-visible:outline-ring";

/**
 * Search box (A9): an app name or developer-docs URL, plus "Tailor it".
 * Anything left blank becomes a stated default in the guide, and all audience
 * stages are shown.
 */
export function SearchForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [query, setQuery] = useState(params.get("q") ?? "");
  const [open, setOpen] = useState(false);
  const [audience, setAudience] = useState<Audience>("");
  const [useCase, setUseCase] = useState("");
  const [account, setAccount] = useState<Account>("");
  const [data, setData] = useState<Data>("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const inputs = {
      ...(audience && { audience }),
      ...(useCase.trim() && { useCase: useCase.trim() }),
      ...(account && { accountType: account }),
      ...(data && { dataOnServers: data === "yes" }),
    };
    const res = await fetch("/api/runs", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ query, inputs }),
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
          {busy ? "Starting…" : "Get the path"}
        </Button>
      </div>
      <p id="search-help" className="text-xs text-muted-foreground">
        Takes about two minutes for a new app; a guide made in the last 7 days for the same inputs opens at once.
      </p>
      <div>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="tailor"
          onClick={() => setOpen(!open)}
          className="inline-flex items-center gap-1 rounded text-sm font-medium hover:underline focus-visible:outline-2 focus-visible:outline-ring"
        >
          <ChevronDown aria-hidden="true" className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} />
          Tailor it (optional)
        </button>
        {open && (
          <div id="tailor" className="mt-3 grid gap-3 rounded-lg border p-4 sm:grid-cols-2">
            <label className="space-y-1 text-sm">
              <span className="font-medium">Who will connect?</span>
              <select
                className={selectClass}
                value={audience}
                onChange={(e) => setAudience(e.target.value as Audience)}
              >
                <option value="">Not sure: show every stage</option>
                <option value="testing">Me and a few testers</option>
                <option value="private">Only my own organisation</option>
                <option value="public">Any user (public launch)</option>
              </select>
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-medium">Your account type</span>
              <select className={selectClass} value={account} onChange={(e) => setAccount(e.target.value as Account)}>
                <option value="">Not stated</option>
                <option value="personal">Personal account</option>
                <option value="company">Company account</option>
                <option value="enterprise">Enterprise account</option>
              </select>
            </label>
            <label className="space-y-1 text-sm sm:col-span-2">
              <span className="font-medium">What will your agent do?</span>
              <Input
                value={useCase}
                onChange={(e) => setUseCase(e.target.value)}
                maxLength={300}
                placeholder="e.g. read and draft replies to email"
              />
            </label>
            <fieldset className="space-y-1 text-sm sm:col-span-2">
              <legend className="font-medium">Will restricted user data be stored on your servers?</legend>
              <div className="flex flex-wrap gap-4 pt-1">
                {(
                  [
                    ["", "Not sure"],
                    ["yes", "Yes"],
                    ["no", "No"],
                  ] as const
                ).map(([value, label]) => (
                  <label key={value} className="inline-flex items-center gap-1.5">
                    <input
                      type="radio"
                      name="data"
                      value={value}
                      checked={data === value}
                      onChange={() => setData(value)}
                      className="accent-primary"
                    />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}

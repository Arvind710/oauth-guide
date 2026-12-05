"use client";

import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { Inputs } from "@/lib/schema/guide";

/** Starts a fresh run for the same app and inputs, bypassing the 7-day reuse (A5). */
export function RegenerateButton({ query, inputs }: { query: string; inputs: Omit<Inputs, "assumedDefaults"> }) {
  const router = useRouter();
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });
  async function regenerate() {
    setState({ busy: true });
    const res = await fetch("/api/runs", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ query, inputs, regenerate: true }),
    }).catch(() => null);
    const body = (await res?.json().catch(() => null)) as { url?: string; error?: string } | null;
    if (res?.ok && body?.url) router.push(body.url);
    else setState({ busy: false, error: body?.error ?? "Couldn't start a new run." });
  }
  return (
    <span className="inline-flex items-center gap-2">
      <Button type="button" size="sm" variant="ghost" onClick={regenerate} disabled={state.busy}>
        <RefreshCw aria-hidden="true" className={state.busy ? "animate-spin" : undefined} />
        {state.busy ? "Starting…" : "Regenerate"}
      </Button>
      {state.error && (
        <span className="text-xs text-destructive" role="alert">
          {state.error}
        </span>
      )}
    </span>
  );
}

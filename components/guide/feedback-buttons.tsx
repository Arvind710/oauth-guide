"use client";

import { ThumbsDown, ThumbsUp } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { AudienceStage } from "@/lib/schema/guide";

/** "Did this match your experience?" for one stage (A27). One click, counters only. */
export function FeedbackButtons({ slug, version, stage }: { slug: string; version: string; stage: AudienceStage }) {
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed">("idle");
  async function send(matched: boolean) {
    setState("sending");
    const res = await fetch("/api/feedback", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ slug, version, stage, matched }),
    }).catch(() => null);
    setState(res?.ok ? "sent" : "failed");
  }
  if (state === "sent")
    return (
      <p className="text-xs text-muted-foreground" role="status">
        Thanks: recorded for this guide version.
      </p>
    );
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      <span id={`fb-${stage}`}>Did this match your experience?</span>
      <div role="group" aria-labelledby={`fb-${stage}`} className="flex gap-1">
        <Button size="xs" variant="outline" disabled={state === "sending"} onClick={() => send(true)}>
          <ThumbsUp aria-hidden="true" /> Yes
        </Button>
        <Button size="xs" variant="outline" disabled={state === "sending"} onClick={() => send(false)}>
          <ThumbsDown aria-hidden="true" /> No
        </Button>
      </div>
      {state === "failed" && <span role="status">Couldn&apos;t record that.</span>}
    </div>
  );
}

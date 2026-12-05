"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";

/** Copies text, or the body of `fetchUrl`, to the clipboard and confirms it. */
export function CopyButton({
  label,
  text,
  fetchUrl,
  variant = "outline",
}: {
  label: string;
  text?: string;
  fetchUrl?: string;
  variant?: "outline" | "ghost" | "secondary";
}) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  async function copy() {
    try {
      let value = text ?? "";
      if (fetchUrl) {
        const res = await fetch(fetchUrl);
        if (!res.ok) throw new Error(String(res.status));
        value = await res.text();
      }
      if (text === undefined && !fetchUrl) value = window.location.href;
      await navigator.clipboard.writeText(value);
      setState("copied");
    } catch {
      setState("failed");
    }
    setTimeout(() => setState("idle"), 2000);
  }
  return (
    <Button type="button" size="sm" variant={variant} onClick={copy} aria-live="polite">
      {state === "copied" ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
      {state === "copied" ? "Copied" : state === "failed" ? "Copy failed" : label}
    </Button>
  );
}

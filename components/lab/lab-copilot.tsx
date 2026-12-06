"use client";

import { AlertTriangle, Loader2, MessageSquare, Send, X } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Cited, DraftBox } from "@/components/copilot/copilot-panel";
import { TagChip } from "@/components/guide/tag-chip";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import type { LabAction } from "@/lib/lab/copilot";
import { matchPitfall, type PitfallHit } from "@/lib/lab/help";
import { fill } from "@/lib/lab/templates";
import type { ChatMessage, Citation, LoopEvent } from "@/lib/copilot/loop";
import { useLab } from "./lab-context";

/**
 * The guide copilot on a timeline guide. It knows the step you're on (the
 * selector follows the page), checks pasted errors against the guide's known
 * problems for free before calling the model, and can open a step for you.
 * Answers come only from this guide's claims; the chat isn't stored.
 */
type Item =
  | { kind: "user"; text: string }
  | { kind: "answer"; text: string; citations: Citation[]; notCovered: boolean; draft?: string }
  | { kind: "hits"; hits: PitfallHit[]; free: boolean; question?: string; stepId?: string }
  | { kind: "draft"; title: string; text: string }
  | { kind: "note"; text: string }
  | { kind: "error"; text: string };

const SUGGESTIONS = ["What should I do next?", "Why does this step need me?", "Draft a note for my customer's admin"];

export function LabCopilotPanel() {
  const lab = useLab();
  const { guide, choice, inputs, steps, number, current, goTo } = lab;
  const [items, setItems] = useState<Item[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | undefined>();
  const stepId = picked ?? current;
  const listRef = useRef<HTMLOListElement>(null);

  const push = (...add: Item[]) => {
    setItems((prev) => [...prev, ...add]);
    requestAnimationFrame(() => listRef.current?.lastElementChild?.scrollIntoView({ block: "nearest" }));
  };

  const history = (next: string): ChatMessage[] =>
    [
      ...items.flatMap((i): ChatMessage[] =>
        i.kind === "user"
          ? [{ role: "user", text: i.text }]
          : i.kind === "answer"
            ? [{ role: "assistant", text: i.text }]
            : [],
      ),
      { role: "user" as const, text: next },
    ].slice(-12);

  function apply(a: LabAction) {
    if (a.kind === "go_to_step") {
      goTo(a.stepId);
      push({ kind: "note", text: `Opened step ${number.get(a.stepId)} on the page.` });
    } else if (a.kind === "pitfalls") push({ kind: "hits", hits: a.hits, free: false });
    else push({ kind: "draft", title: a.title, text: a.text });
  }

  async function send(text: string, at = stepId, direct = false) {
    const q = text.trim();
    if (!q || busy) return;
    setInput("");
    push({ kind: "user", text: q });

    // Free first: a pasted error or a description of a known problem is answered from the guide's pitfalls.
    if (!direct) {
      if (/^(what('s| should i do)? next|where am i)\??$/i.test(q) && current) {
        const n = number.get(current)!;
        goTo(current);
        push({ kind: "note", text: `Next is step ${n}: ${steps[n - 1].title}. It's open on the page.` });
        return;
      }
      const hits = matchPitfall(q, guide, choice, at).filter((h) => h.exact || h.score >= 0.6);
      if (hits.length) {
        push({ kind: "hits", hits, free: true, question: q, ...(at ? { stepId: at } : {}) });
        return;
      }
    }
    await callModel(q, at);
  }

  async function callModel(q: string, at: string | undefined) {
    setBusy("Reading the guide…");
    try {
      const res = await fetch("/api/lab/copilot", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          slug: guide.slug,
          messages: history(q),
          choice: { account: choice.account, audience: choice.audience },
          inputs,
          ...(at ? { stepId: at } : {}),
        }),
      });
      if (!res.ok || !res.body) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        push({ kind: "error", text: err.error ?? "The copilot is unavailable right now." });
        return;
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const blocks = buffer.split("\n\n");
        buffer = blocks.pop() ?? "";
        for (const block of blocks) {
          const data = block.split("\n").find((l) => l.startsWith("data: "));
          if (!data) continue;
          const e = JSON.parse(data.slice(6)) as LoopEvent<LabAction>;
          if (e.type === "activity") setBusy(e.message);
          else if (e.type === "action") apply(e.action);
          else if (e.type === "error") push({ kind: "error", text: e.message });
          else if (e.type === "answer")
            push({ kind: "answer", text: e.text, citations: e.citations, notCovered: e.notCovered, draft: e.draft });
        }
      }
    } catch {
      push({ kind: "error", text: "Connection lost. The guide is unaffected; try again." });
    } finally {
      setBusy(null);
    }
  }

  // Questions sent from a step ("Ask the copilot") arrive through the provider.
  const sendRef = useRef(send);
  useEffect(() => {
    sendRef.current = send;
  });
  useEffect(
    () =>
      lab.registerCopilot((r) => {
        if (r.stepId) setPicked(r.stepId);
        void sendRef.current(r.text, r.stepId, r.direct);
      }),
    [lab.registerCopilot], // eslint-disable-line react-hooks/exhaustive-deps -- stable callback
  );

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 text-sm">
      <div className="space-y-1">
        <label
          htmlFor="lab-copilot-at"
          className="block text-xs font-semibold tracking-wide text-muted-foreground uppercase"
        >
          Which step are you on?
        </label>
        <select
          id="lab-copilot-at"
          value={stepId ?? ""}
          onChange={(e) => {
            setPicked(e.target.value || undefined);
            if (e.target.value) goTo(e.target.value);
          }}
          className="h-9 w-full rounded-md border bg-background px-2 text-sm focus-visible:outline-2 focus-visible:outline-ring"
        >
          {steps.map((s, i) => (
            <option key={s.id} value={s.id}>
              {i + 1}. {s.short}
              {s.id === current ? " (next to do)" : ""}
            </option>
          ))}
        </select>
      </div>

      <ol ref={listRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto" aria-live="polite">
        {items.length === 0 && (
          <li className="space-y-2 text-muted-foreground">
            <p>Paste an error, describe what you see, or ask about a step. Known problems are matched for free.</p>
            <div className="flex flex-wrap gap-1.5">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => void send(s)}
                  className="rounded-full border px-2.5 py-1 text-xs hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                >
                  {s}
                </button>
              ))}
            </div>
          </li>
        )}
        {items.map((item, i) => (
          <li key={i}>
            <ItemView
              item={item}
              busy={!!busy}
              fillText={(t) => fill(t, inputs)}
              number={number}
              onGo={goTo}
              onAsk={(q, at) => void callModel(q, at)}
            />
          </li>
        ))}
        {busy && (
          <li className="flex items-center gap-2 text-muted-foreground">
            <Loader2 aria-hidden="true" className="size-4 animate-spin" /> {busy}
          </li>
        )}
      </ol>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
        className="flex items-end gap-2"
      >
        <label htmlFor="lab-copilot-input" className="sr-only">
          Message the guide copilot
        </label>
        <textarea
          id="lab-copilot-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send(input);
            }
          }}
          rows={2}
          maxLength={4000}
          placeholder="e.g. Error 400: redirect_uri_mismatch"
          className="min-h-9 flex-1 resize-none rounded-md border bg-background px-2 py-1.5 text-sm focus-visible:outline-2 focus-visible:outline-ring"
        />
        <Button type="submit" size="icon" disabled={!!busy || !input.trim()} aria-label="Send">
          <Send aria-hidden="true" className="size-4" />
        </Button>
      </form>
      <p className="text-xs text-muted-foreground">
        Answers come only from this guide. Your messages aren&apos;t stored.
      </p>
    </div>
  );
}

function ItemView({
  item,
  busy,
  fillText,
  number,
  onGo,
  onAsk,
}: {
  item: Item;
  busy: boolean;
  fillText: (t: string) => string;
  number: Map<string, number>;
  onGo: (id: string) => void;
  onAsk: (q: string, stepId?: string) => void;
}) {
  switch (item.kind) {
    case "user":
      return <p className="ml-6 rounded-lg bg-muted px-3 py-2 whitespace-pre-wrap">{item.text}</p>;
    case "note":
      return <p className="text-xs text-muted-foreground">{item.text}</p>;
    case "error":
      return <p className="text-destructive">{item.text}</p>;
    case "draft":
      return <DraftBox title={item.title} text={item.text} />;
    case "answer":
      return (
        <div className="space-y-2">
          <Cited text={item.text} citations={item.citations} />
          {item.citations.length > 0 && (
            <ol className="space-y-1 border-l-2 pl-2 text-xs text-muted-foreground">
              {item.citations.map((c, i) => (
                <li key={c.id}>
                  <a href={`#claim-${c.id}`} className="hover:underline">
                    [{i + 1}] {c.text}
                  </a>{" "}
                  <TagChip tag={c.tag} />
                </li>
              ))}
            </ol>
          )}
          {item.draft && <DraftBox title="Draft (you send it)" text={item.draft} />}
        </div>
      );
    case "hits":
      return (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">
            {item.free ? "A known problem in this guide (matched in your browser):" : "Known problems that match:"}
          </p>
          <ul className="space-y-2">
            {item.hits.slice(0, 3).map((h) => (
              <li key={`${h.stepId}-${h.what}`} className="rounded-lg border p-2">
                <p className="flex gap-1.5">
                  {h.blocker && (
                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-rose-600" aria-label="blocker" />
                  )}
                  <span>
                    {fillText(h.what)}
                    {h.error && (
                      <>
                        {" "}
                        <code className="font-mono text-xs">{h.error}</code>
                      </>
                    )}
                  </span>
                </p>
                <p className="mt-1 text-xs">
                  <strong>Fix:</strong> {fillText(h.fix)}
                </p>
                <button
                  type="button"
                  onClick={() => onGo(h.stepId)}
                  className="mt-1 text-xs underline underline-offset-2"
                >
                  Step {number.get(h.stepId) ?? h.n}: {h.stepTitle}
                </button>
              </li>
            ))}
          </ul>
          {item.free && item.question && (
            <Button size="sm" variant="outline" disabled={busy} onClick={() => onAsk(item.question!, item.stepId)}>
              <MessageSquare aria-hidden="true" /> Not it? Ask the copilot
            </Button>
          )}
        </div>
      );
  }
}

const XL = "(min-width: 80rem)";
const subscribeXl = (fn: () => void) => {
  const m = window.matchMedia(XL);
  m.addEventListener("change", fn);
  return () => m.removeEventListener("change", fn);
};

/**
 * Right column at xl; a bottom sheet below that, opened by the button or by
 * "Ask the copilot". Exactly one panel is mounted, so a request is sent once.
 */
export function LabCopilotDock() {
  const { copilotOpen, setCopilotOpen } = useLab();
  const xl = useSyncExternalStore(
    subscribeXl,
    () => window.matchMedia(XL).matches,
    () => false,
  );
  if (xl && copilotOpen)
    return (
      <aside aria-label="Guide copilot">
        <div className="sticky top-20 flex h-[calc(100vh-6rem)] flex-col rounded-xl border p-4">
          <div className="mb-3 flex items-center justify-between">
            <p className="flex items-center gap-2 font-medium">
              <MessageSquare aria-hidden="true" className="size-4" /> Guide copilot
            </p>
            <button
              type="button"
              onClick={() => setCopilotOpen(false)}
              className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              aria-label="Close the copilot"
              title="Close"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
          <LabCopilotPanel />
        </div>
      </aside>
    );
  return (
    <div className="fixed right-4 bottom-4 z-40">
      {!copilotOpen || !xl ? (
        <Button className="rounded-full shadow-lg" onClick={() => setCopilotOpen(true)}>
          <MessageSquare aria-hidden="true" className="size-4" /> Ask the copilot
        </Button>
      ) : null}
      {!xl && (
        <Sheet open={copilotOpen} onOpenChange={setCopilotOpen}>
          <SheetContent side="bottom" className="h-[80vh] p-4">
            <SheetTitle>Guide copilot</SheetTitle>
            <SheetDescription className="sr-only">Ask about a step or paste an error.</SheetDescription>
            <LabCopilotPanel />
          </SheetContent>
        </Sheet>
      )}
    </div>
  );
}

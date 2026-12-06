"use client";

import { Loader2, MessageSquare, Send, Share2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { CopyButton } from "@/components/site/copy-button";
import { TagChip } from "@/components/guide/tag-chip";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { ChatMessage, Citation, CopilotEvent } from "@/lib/copilot/loop";
import { matchState, STATE_INFO } from "@/lib/copilot/navigator";
import type { CopilotAction } from "@/lib/copilot/tools";
import type { ErrorHit } from "@/lib/error-lookup";
import { JOURNEY_STATES } from "@/lib/schema/constants";
import type { JourneyState } from "@/lib/schema/guide";
import { useNavigator } from "./navigator-context";

/**
 * The guide copilot (A20, A32): "Where are you?", then questions answered
 * only from this guide's claims. A message that only says where the
 * developer is updates the page locally, with no model call. Chat lives in
 * this component's state only.
 */
type Item =
  | { kind: "user"; text: string }
  | { kind: "answer"; text: string; citations: Citation[]; notCovered: boolean; draft?: string }
  | { kind: "note"; text: string }
  | { kind: "errors"; hits: ErrorHit[] }
  | { kind: "draft"; title: string; text: string }
  | { kind: "retailor"; inputs: Record<string, unknown>; changes: string[] }
  | { kind: "research"; question: string }
  | { kind: "error"; text: string };

const SUGGESTIONS = ["What should I do next?", "How long will review take?", "Draft a note for my customer's admin"];

export function CopilotPanel({ product }: { product: string }) {
  const nav = useNavigator();
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const listRef = useRef<HTMLOListElement>(null);
  if (!nav) return null;
  const { guide, state } = nav;

  const push = (...add: Item[]) => {
    setItems((prev) => [...prev, ...add]);
    requestAnimationFrame(() => listRef.current?.lastElementChild?.scrollIntoView({ block: "nearest" }));
  };

  /** The chat as the API sees it: only questions and answers, last 12. */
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

  function apply(action: CopilotAction) {
    if (action.kind === "set_state") {
      nav!.setState(action.state);
      if (action.state.at) push({ kind: "note", text: `Your place: ${STATE_INFO[action.state.at].name}.` });
    } else if (action.kind === "errors") push({ kind: "errors", hits: action.hits });
    else if (action.kind === "draft") push({ kind: "draft", title: action.title, text: action.text });
    else if (action.kind === "retailor") push({ kind: "retailor", inputs: action.inputs, changes: action.changes });
    else if (action.kind === "research") push({ kind: "research", question: action.question });
  }

  async function send(text: string) {
    const q = text.trim();
    if (!q || busy) return;
    setInput("");
    push({ kind: "user", text: q });

    // "We submitted three weeks ago": update the page locally, no model call (A32).
    const at = matchState(q);
    if (at) nav!.setAt(at);
    if (at && !q.includes("?") && q.split(/\s+/).length <= 12) {
      push({
        kind: "note",
        text: `Got it: ${STATE_INFO[at].name}. “Do this next” and the highlighted sections now follow that.`,
      });
      return;
    }

    setBusy("Reading the guide…");
    try {
      const res = await fetch("/api/copilot", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          slug: guide.slug,
          version: guide.version,
          messages: history(q),
          state: at ? { ...state, at } : state,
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
          const e = JSON.parse(data.slice(6)) as CopilotEvent;
          if (e.type === "activity") setBusy(e.message);
          else if (e.type === "action") apply(e.action);
          else if (e.type === "error") push({ kind: "error", text: e.message });
          else if (e.type === "answer") {
            push({ kind: "answer", text: e.text, citations: e.citations, notCovered: e.notCovered, draft: e.draft });
            if (e.notCovered && e.offerResearch) push({ kind: "research", question: e.offerResearch });
          }
        }
      }
    } catch {
      push({ kind: "error", text: "Connection lost. The guide is unaffected; try again." });
    } finally {
      setBusy(null);
    }
  }

  async function research(question: string) {
    setBusy("Researching (about 30 seconds)…");
    try {
      const res = await fetch("/api/copilot/research", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slug: guide.slug, version: guide.version, question }),
      });
      const body = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !body.url) {
        push({ kind: "error", text: body.error ?? "Research failed; the guide is unchanged." });
        return;
      }
      push({ kind: "note", text: "Added to the guide as a new version. Opening it…" });
      router.push(body.url);
    } finally {
      setBusy(null);
    }
  }

  async function retailor(inputs: Record<string, unknown>) {
    setBusy("Starting a re-tailored guide…");
    try {
      const res = await fetch("/api/runs", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ query: product, inputs }),
      });
      const body = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !body.url) push({ kind: "error", text: body.error ?? "Couldn't start the run." });
      else router.push(body.url);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 text-sm">
      <div className="space-y-2">
        <label
          htmlFor="copilot-at"
          className="block text-xs font-semibold tracking-wide text-muted-foreground uppercase"
        >
          Where are you?
        </label>
        <select
          id="copilot-at"
          value={state.at ?? ""}
          onChange={(e) => nav.setAt((e.target.value || undefined) as JourneyState | undefined)}
          className="h-9 w-full rounded-md border bg-background px-2 text-sm focus-visible:outline-2 focus-visible:outline-ring"
        >
          <option value="">Not set</option>
          {JOURNEY_STATES.map((s) => (
            <option key={s} value={s}>
              {STATE_INFO[s].pick}
            </option>
          ))}
        </select>
        <ShareProgress url={nav.shareUrl} />
      </div>

      <ol ref={listRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto" aria-live="polite">
        {items.length === 0 && (
          <li className="space-y-2 text-muted-foreground">
            <p>Ask about this guide, paste an error or a reviewer&apos;s email, or say where you are.</p>
            <div className="flex flex-wrap gap-1.5">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => send(s)}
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
            <ItemView item={item} busy={!!busy} onResearch={research} onRetailor={retailor} />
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
        <label htmlFor="copilot-input" className="sr-only">
          Message the guide copilot
        </label>
        <textarea
          id="copilot-input"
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
          placeholder="e.g. we submitted three weeks ago"
          className="min-h-9 flex-1 resize-none rounded-md border bg-background px-2 py-1.5 text-sm focus-visible:outline-2 focus-visible:outline-ring"
        />
        <Button type="submit" size="icon" disabled={!!busy || !input.trim()} aria-label="Send">
          <Send aria-hidden="true" className="size-4" />
        </Button>
      </form>
      <p className="text-xs text-muted-foreground">
        Answers come only from this guide&apos;s claims. Your messages aren&apos;t stored.
      </p>
    </div>
  );
}

/** Answer text with [claim-id] citations turned into links to the claim on the page. */
export function Cited({ text, citations }: { text: string; citations: Citation[] }) {
  const known = new Map(citations.map((c, i) => [c.id, i + 1]));
  const parts = text.split(/(\[[a-z0-9][a-z0-9._-]*\])/gi);
  return (
    <p className="whitespace-pre-wrap">
      {parts.map((p, i) => {
        const id = /^\[(.+)\]$/.exec(p)?.[1];
        const n = id ? known.get(id) : undefined;
        if (!id || !n) return p;
        return (
          <a key={i} href={`#claim-${id}`} className="align-super text-xs underline underline-offset-2">
            [{n}]
          </a>
        );
      })}
    </p>
  );
}

function ItemView({
  item,
  busy,
  onResearch,
  onRetailor,
}: {
  item: Item;
  busy: boolean;
  onResearch: (q: string) => void;
  onRetailor: (inputs: Record<string, unknown>) => void;
}) {
  switch (item.kind) {
    case "user":
      return <p className="ml-6 rounded-lg bg-muted px-3 py-2 whitespace-pre-wrap">{item.text}</p>;
    case "note":
      return <p className="text-xs text-muted-foreground">{item.text}</p>;
    case "error":
      return <p className="text-destructive">{item.text}</p>;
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
          {item.draft && <DraftBox title="Draft reply (you send it)" text={item.draft} />}
        </div>
      );
    case "draft":
      return <DraftBox title={item.title} text={item.text} />;
    case "errors":
      return item.hits.length === 0 ? (
        <p className="text-muted-foreground">No guide lists that error yet.</p>
      ) : (
        <ul className="space-y-2">
          {item.hits.slice(0, 3).map((h) => (
            <li key={`${h.slug}-${h.claimId}`} className="rounded-lg border p-2">
              <p className="font-medium">
                {h.product}: <code className="font-mono text-xs">{h.error}</code>
              </p>
              <p className="text-xs">{h.explanation}</p>
              <a href={`/guides/${h.slug}#claim-${h.claimId}`} className="text-xs underline underline-offset-2">
                In the guide
              </a>
            </li>
          ))}
        </ul>
      );
    case "research":
      return (
        <div className="rounded-lg border border-primary/30 bg-primary/5 p-3">
          <p className="font-medium">Research it?</p>
          <p className="mt-1 text-xs text-muted-foreground">
            “{item.question}”: a narrow search of official docs and developer reports (about 30 seconds). The answer is
            added to this guide as a new version with tagged, self-checked claims.
          </p>
          <Button size="sm" className="mt-2" disabled={busy} onClick={() => onResearch(item.question)}>
            Research it
          </Button>
        </div>
      );
    case "retailor":
      return (
        <div className="rounded-lg border p-3">
          <p className="font-medium">Re-tailor this guide?</p>
          <ul className="mt-1 list-disc pl-5 text-xs">
            {item.changes.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-muted-foreground">Starts a new live run (2 to 4 minutes).</p>
          <Button size="sm" className="mt-2" disabled={busy} onClick={() => onRetailor(item.inputs)}>
            Generate it
          </Button>
        </div>
      );
  }
}

function ShareProgress({ url }: { url: () => string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={async () => {
        await navigator.clipboard.writeText(url()).catch(() => undefined);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
    >
      <Share2 aria-hidden="true" className="size-4" /> {copied ? "Progress link copied" : "Share my progress"}
    </Button>
  );
}

export function DraftBox({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-lg border p-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold">{title}</p>
        <CopyButton label="Copy" text={text} variant="ghost" />
      </div>
      <pre className="mt-1 max-h-48 overflow-auto text-xs whitespace-pre-wrap">{text}</pre>
    </div>
  );
}

/** Right column at xl; a bottom sheet below that. */
export function CopilotDock({ product }: { product: string }) {
  return (
    <>
      <aside aria-label="Guide copilot" className="hidden xl:block">
        <div className="sticky top-20 flex h-[calc(100vh-6rem)] flex-col rounded-xl border p-4">
          <p className="mb-3 flex items-center gap-2 font-medium">
            <MessageSquare aria-hidden="true" className="size-4" /> Guide copilot
          </p>
          <CopilotPanel product={product} />
        </div>
      </aside>
      <div className="fixed right-4 bottom-4 z-40 xl:hidden">
        <Sheet>
          <SheetTrigger asChild>
            <Button className="rounded-full shadow-lg">
              <MessageSquare aria-hidden="true" className="size-4" /> Copilot
            </Button>
          </SheetTrigger>
          <SheetContent side="bottom" className="h-[80vh] p-4">
            <SheetTitle>Guide copilot</SheetTitle>
            <SheetDescription className="sr-only">Ask about this guide or say where you are.</SheetDescription>
            <CopilotPanel product={product} />
          </SheetContent>
        </Sheet>
      </div>
    </>
  );
}

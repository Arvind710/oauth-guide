"use client";

import { quoteLink } from "@/lib/text-fragment";
import {
  AlertTriangle,
  FlaskConical,
  History,
  Loader2,
  MessageSquare,
  Paperclip,
  Send,
  Trash2,
  Undo2,
  X,
  ImagePlus,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Cited, DraftBox } from "@/components/copilot/copilot-panel";
import { TagChip } from "@/components/guide/tag-chip";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import type { LabAction } from "@/lib/lab/copilot";
import { matchPitfall, type PitfallHit } from "@/lib/lab/help";
import { fmtMinutes, stepsFor, type Answers } from "@/lib/lab/path";
import { fill, type LabInputs } from "@/lib/lab/templates";
import type { Citation, LoopEvent } from "@/lib/copilot/loop";
import { chatHistory } from "@/lib/lab/chat";
import type { Tag } from "@/lib/schema/guide";
import type { LabStep } from "@/lib/schema/guide-v2";
import { useLab } from "./lab-context";
import { usePersistent } from "./use-persistent";

/**
 * The guide copilot on a timeline guide. It knows the step you're on (the
 * selector follows the page) and what you've done, checks pasted errors
 * against the guide's known problems for free before calling the model, and
 * acts on the page: it opens or completes steps, changes answers and fills
 * in details, each with Undo. Answers come only from this guide's claims;
 * "Research it" looks further, on request. The chat is kept in this browser.
 */
type Undo =
  { kind: "done"; stepId: string } | { kind: "answers"; previous: Answers } | { kind: "inputs"; previous: LabInputs };

interface ResearchClaim {
  id: string;
  text: string;
  tag: Tag;
  check: string;
  sources: { url: string; title: string; quote?: string }[];
}

type Item =
  | { kind: "user"; text: string; image?: boolean }
  | { kind: "answer"; text: string; citations: Citation[]; notCovered: boolean; draft?: string; research?: string }
  | { kind: "hits"; hits: PitfallHit[]; free: boolean; question?: string; stepId?: string }
  | { kind: "draft"; title: string; text: string }
  | { kind: "note"; text: string }
  | { kind: "did"; text: string; undo?: Undo; undone?: boolean }
  | { kind: "research"; topic: string; claims: ResearchClaim[] }
  | { kind: "error"; text: string };

const KEEP = 30;
const NO_ITEMS: Item[] = [];
const WHERE = /^(what('s| should i do)? next|where am i)\??$/i;

/** Starters for where the developer is: the current step's phase and owner. */
function starters(
  phase: string | undefined,
  step: LabStep | undefined,
  hasCode: boolean,
  hasDrafts: boolean,
  noOAuthApp = false,
) {
  const out = ["Where am I?"];
  const owner = step?.owner;
  if (step && /redirect/i.test(JSON.stringify(step.actions))) out.push("Check my redirect URI");
  if (phase === "core") out.push(ERROR_STARTER);
  if (step?.artifacts.includes("code") && hasCode) out.push("Show me the code");
  if (phase === "launch" && !noOAuthApp) out.push("What happens while I wait for review?");
  if (phase === "launch" && hasDrafts) out.push("Draft a note for my customer's admin");
  if (phase === "parallel") out.push("Why start this now?");
  if (owner === "your-agent") out.push("Give this step to my agent");
  if (out.length < 3) out.push("Why does this step need me?");
  return out.slice(0, 4);
}

const ERROR_STARTER = "I got an error";

export function LabCopilotPanel() {
  const lab = useLab();
  const { guide, choice, inputs, filled, steps, number, current, goTo, done } = lab;
  // The open chat lasts for this tab (sessionStorage), so a new visit starts fresh;
  // the last chat is also kept in localStorage and offered as "Continue last chat".
  const [open, setOpen] = usePersistent<Item[]>(`lab:chat:${guide.slug}`, NO_ITEMS, "session");
  const [last, setLast] = usePersistent<Item[]>(`lab:chat:${guide.slug}`, NO_ITEMS);
  const items = useMemo(() => (Array.isArray(open) ? open : NO_ITEMS), [open]);
  const lastChat = Array.isArray(last) ? last : NO_ITEMS;
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const [input, setInput] = useState("");
  /** A screenshot waiting to be sent with the next message (never saved with the chat). */
  const [shot, setShot] = useState<{ mediaType: "image/jpeg"; data: string; url: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  /** Downscales to at most 1600 px wide as JPEG, so a screenshot stays well under the request limit. */
  async function attach(file: File | null | undefined) {
    if (!file || !file.type.startsWith("image/")) return;
    try {
      const bmp = await createImageBitmap(file);
      const scale = Math.min(1, 1600 / bmp.width);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bmp.width * scale);
      canvas.height = Math.round(bmp.height * scale);
      canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL("image/jpeg", 0.85);
      const data = url.slice(url.indexOf(",") + 1);
      if (data.length > 2_000_000)
        return push({ kind: "error", text: "That screenshot is too large; crop it and try again." });
      setShot({ mediaType: "image/jpeg", data, url });
    } catch {
      push({ kind: "error", text: "Couldn't read that image." });
    }
  }
  const [busy, setBusy] = useState<string | null>(null);
  /** The step attached as context, like a file in a chat: optional, and removable. */
  const [picked, setPicked] = useState<string | undefined>();
  const [choosing, setChoosing] = useState(false);
  const stepId = picked;
  const listRef = useRef<HTMLOListElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const phaseOf = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of stepsFor(guide, choice)) for (const s of p.steps) m.set(s.id, p.kind);
    return m;
  }, [guide, choice]);
  const at = steps.find((s) => s.id === (stepId ?? current));

  const save = (next: Item[]) => {
    itemsRef.current = next.slice(-KEEP);
    setOpen(itemsRef.current);
    setLast(itemsRef.current);
  };
  const push = (...add: Item[]) => {
    save([...itemsRef.current, ...add]);
    requestAnimationFrame(() => listRef.current?.lastElementChild?.scrollIntoView({ block: "nearest" }));
  };
  const patch = (i: number, item: Item) => save(itemsRef.current.map((x, j) => (j === i ? item : x)));

  /** The chat for the model: the developer's messages, answers, and matched problems in words. */
  const history = (note?: string) => chatHistory(itemsRef.current, note);

  function apply(a: LabAction) {
    switch (a.kind) {
      case "go_to_step":
        goTo(a.stepId);
        return push({ kind: "note", text: `Opened step ${number.get(a.stepId)} on the page.` });
      case "pitfalls":
        return push({ kind: "hits", hits: a.hits, free: false });
      case "draft":
        return push({ kind: "draft", title: a.title, text: a.text });
      case "mark_done":
        if (!done.includes(a.stepId)) lab.toggleDone(a.stepId);
        return push({
          kind: "did",
          text: `Marked step ${number.get(a.stepId)} done.`,
          undo: { kind: "done", stepId: a.stepId },
        });
      case "set_answer": {
        const q = guide.questions.find((x) => x.id === a.questionId);
        lab.setChoice({ ...choice, [a.questionId]: a.values });
        const labels = q?.options.filter((o) => a.values.includes(o.value)).map((o) => o.label) ?? a.values;
        return push({
          kind: "did",
          text: `Changed "${q?.label ?? a.questionId}" to ${labels.join(", ")}. The steps below now match.`,
          undo: { kind: "answers", previous: choice },
        });
      }
      case "set_field": {
        const field = guide.fields.find((x) => x.id === a.fieldId);
        lab.setInputs({ ...inputs, [a.fieldId]: a.value });
        return push({
          kind: "did",
          text: `Set ${field?.label ?? a.fieldId} to "${a.value}". Drafts and code use it.`,
          undo: { kind: "inputs", previous: inputs },
        });
      }
    }
  }

  function undo(i: number) {
    const item = itemsRef.current[i];
    if (item?.kind !== "did" || !item.undo || item.undone) return;
    const u = item.undo;
    if (u.kind === "done") {
      if (done.includes(u.stepId)) lab.toggleDone(u.stepId);
    } else if (u.kind === "answers") lab.setChoice(u.previous);
    else lab.setInputs(u.previous);
    patch(i, { ...item, undone: true });
  }

  /** "Where am I?", answered in the browser. */
  function whereAmI() {
    const left = steps.filter((s) => !done.includes(s.id));
    const minutes = left.reduce<[number, number]>(
      (t, s) => [t[0] + s.time.activeMin[0], t[1] + s.time.activeMin[1]],
      [0, 0],
    );
    if (!current) return push({ kind: "note", text: `All ${steps.length} steps are done.` });
    const n = number.get(current)!;
    goTo(current);
    push({
      kind: "note",
      text: `${steps.length - left.length} of ${steps.length} steps done. Next is step ${n}: ${steps[n - 1].title} (open on the page). About ${fmtMinutes(minutes)} of work left${left.some((s) => s.time.waitDays?.[1]) ? ", plus provider waits" : ""}.`,
    });
  }

  async function send(text: string, at = stepId, direct = false) {
    const img = shot;
    const q = text.trim() || (img ? "What does this screenshot show, and what should I do?" : "");
    if (!q || busy) return;
    setInput("");
    setShot(null);
    push({ kind: "user", text: q, ...(img ? { image: true } : {}) });
    if (img) return callModel(at, undefined, img);

    // Free first: where you are, and pasted errors or known problems, are answered in the browser.
    if (!direct) {
      if (WHERE.test(q)) return whereAmI();
      const hits = matchPitfall(q, guide, choice, at).filter((h) => h.exact || h.score >= 0.6);
      if (hits.length) return push({ kind: "hits", hits, free: true, question: q, ...(at ? { stepId: at } : {}) });
    }
    await callModel(at);
  }

  async function callModel(at: string | undefined, note?: string, img?: { mediaType: string; data: string }) {
    setBusy("Reading the guide…");
    try {
      const res = await fetch("/api/lab/copilot", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          slug: guide.slug,
          messages: history(note),
          answers: choice,
          inputs,
          done,
          ...(at ? { stepId: at } : {}),
          ...(img ? { image: { mediaType: img.mediaType, data: img.data } } : {}),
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
        const { value, done: end } = await reader.read();
        if (end) break;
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
          else if (e.type === "answer" && (e.text || e.notCovered)) {
            const question = [...itemsRef.current].reverse().find((i) => i.kind === "user");
            push({
              kind: "answer",
              text: e.text,
              citations: e.citations,
              notCovered: e.notCovered,
              ...(e.draft ? { draft: e.draft } : {}),
              ...(e.notCovered && question?.kind === "user" ? { research: question.text.slice(0, 200) } : {}),
            });
          }
        }
      }
    } catch {
      push({ kind: "error", text: "Connection lost. The guide is unaffected; try again." });
    } finally {
      setBusy(null);
    }
  }

  async function research(i: number, question: string) {
    const item = itemsRef.current[i];
    if (item?.kind === "answer") patch(i, { ...item, research: undefined });
    setBusy("Researching official docs and developer reports (about 30 to 60 s)…");
    try {
      const res = await fetch("/api/lab/research", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slug: guide.slug, question }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        topic?: string;
        claims?: ResearchClaim[];
      };
      if (!res.ok || !body.claims) push({ kind: "error", text: body.error ?? "Research failed." });
      else push({ kind: "research", topic: body.topic ?? question, claims: body.claims });
    } catch {
      push({ kind: "error", text: "Connection lost during research; try again." });
    } finally {
      setBusy(null);
    }
  }

  /** "Stuck?" on a step: open on it, list its known problems, and wait for the developer. */
  function helpWith(id: string) {
    setPicked(id);
    const s = steps.find((x) => x.id === id);
    const n = number.get(id);
    if (s)
      push({
        kind: "note",
        text: `Step ${n}: ${s.title}. Paste the error or describe what you see; it's checked against this guide's known problems first, for free.${
          s.pitfalls.length ? ` Known problems here: ${s.pitfalls.map((p) => fill(p.what, filled)).join("; ")}.` : ""
        }`,
      });
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  // Questions sent from a step ("Stuck?", "Ask the copilot") arrive through the provider.
  const sendRef = useRef({ send, helpWith });
  useEffect(() => {
    sendRef.current = { send, helpWith };
  });
  useEffect(
    () =>
      lab.registerCopilot((r) => {
        if (r.stepId) setPicked(r.stepId);
        if (!r.text && r.stepId) sendRef.current.helpWith(r.stepId);
        else void sendRef.current.send(r.text, r.stepId, r.direct);
      }),
    [lab.registerCopilot], // eslint-disable-line react-hooks/exhaustive-deps -- stable callback
  );

  const picks = starters(
    at ? phaseOf.get(at.id) : undefined,
    at,
    !!guide.oauth,
    guide.drafts.length > 0,
    !!guide.noOAuthApp,
  );

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 text-sm">
      <ol ref={listRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto" aria-live="polite">
        {items.length === 0 && (
          <li className="text-muted-foreground">
            Paste an error, describe what you see, or ask about a step. Known problems are matched for free. I can also
            mark steps done, change your answers or fill in your details.
            {lastChat.length > 0 && (
              <button
                type="button"
                onClick={() => save(lastChat)}
                className="mt-2 flex items-center gap-1 rounded-md border px-2 py-1 text-xs text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
              >
                <History aria-hidden="true" className="size-3" /> Continue last chat ({lastChat.length}{" "}
                {lastChat.length === 1 ? "message" : "messages"})
              </button>
            )}
          </li>
        )}
        {items.map((item, i) => (
          <li key={i}>
            <ItemView
              item={item}
              busy={!!busy}
              fillText={(t) => fill(t, filled)}
              number={number}
              onGo={goTo}
              onAsk={() => void callModel(stepId, "(The known problems the page matched were not it.)")}
              onUndo={() => undo(i)}
              onResearch={(q) => void research(i, q)}
            />
          </li>
        ))}
        {busy && (
          <li className="flex items-center gap-2 text-muted-foreground">
            <Loader2 aria-hidden="true" className="size-4 motion-safe:animate-spin" /> {busy}
          </li>
        )}
      </ol>

      {!busy && items.length === 0 && (
        <div className="flex flex-wrap gap-1.5" aria-label="Suggestions">
          {picks.map((s) => (
            <button
              key={s}
              type="button"
              // "I got an error" has nothing to match until the error is pasted: ask for it, with the step's known problems.
              onClick={() => (s === ERROR_STARTER ? helpWith(stepId ?? current ?? steps[0].id) : void send(s))}
              className="rounded-full border px-2.5 py-1 text-xs hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
            >
              {s}
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        {stepId ? (
          <span className="inline-flex max-w-full items-center gap-1 rounded-md border bg-muted/50 py-0.5 pr-0.5 pl-2">
            <Paperclip aria-hidden="true" className="size-3 shrink-0" />
            <span className="truncate">
              Step {number.get(stepId)}: {steps.find((s) => s.id === stepId)?.short}
            </span>
            <button
              type="button"
              onClick={() => setPicked(undefined)}
              className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              aria-label="Remove the step from the question"
            >
              <X aria-hidden="true" className="size-3" />
            </button>
          </span>
        ) : choosing ? (
          <select
            autoFocus
            aria-label="Add a step to your question"
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) setPicked(e.target.value);
              setChoosing(false);
            }}
            onBlur={() => setChoosing(false)}
            className="h-7 max-w-full rounded-md border bg-background px-1.5 text-xs focus-visible:outline-2 focus-visible:outline-ring"
          >
            <option value="" disabled>
              Choose a step…
            </option>
            {steps.map((s, i) => (
              <option key={s.id} value={s.id}>
                {i + 1}. {s.short}
                {done.includes(s.id) ? " (done)" : s.id === current ? " (next to do)" : ""}
              </option>
            ))}
          </select>
        ) : (
          <button
            type="button"
            onClick={() => setChoosing(true)}
            className="inline-flex items-center gap-1 rounded-md border border-dashed px-2 py-0.5 text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <Paperclip aria-hidden="true" className="size-3" /> Add a step (optional)
          </button>
        )}
      </div>

      {shot && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          {/* eslint-disable-next-line @next/next/no-img-element -- a local data URL preview */}
          <img src={shot.url} alt="Screenshot to send" className="h-12 rounded border object-cover" />
          <span>Screenshot attached. It&apos;s sent with your next message and not saved.</span>
          <button
            type="button"
            onClick={() => setShot(null)}
            aria-label="Remove the screenshot"
            className="rounded p-0.5 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <X aria-hidden="true" className="size-3" />
          </button>
        </div>
      )}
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
          ref={inputRef}
          id="lab-copilot-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onPaste={(e) => {
            const file = [...e.clipboardData.items].find((i) => i.type.startsWith("image/"))?.getAsFile();
            if (file) {
              e.preventDefault();
              void attach(file);
            }
          }}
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
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            void attach(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <Button
          type="button"
          size="icon"
          variant="outline"
          onClick={() => fileRef.current?.click()}
          disabled={!!busy}
          aria-label="Attach a screenshot"
          title="Attach a screenshot (or paste one)"
        >
          <ImagePlus aria-hidden="true" className="size-4" />
        </Button>
        <Button type="submit" size="icon" disabled={!!busy || (!input.trim() && !shot)} aria-label="Send">
          <Send aria-hidden="true" className="size-4" />
        </Button>
      </form>
      <p className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>Answers come only from this guide. Your last chat stays in this browser.</span>
        {items.length > 0 && (
          <button
            type="button"
            onClick={() => save([])}
            disabled={!!busy}
            className="inline-flex items-center gap-1 rounded px-1 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <Trash2 aria-hidden="true" className="size-3" /> Clear
          </button>
        )}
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
  onUndo,
  onResearch,
}: {
  item: Item;
  busy: boolean;
  fillText: (t: string) => string;
  number: Map<string, number>;
  onGo: (id: string) => void;
  onAsk: () => void;
  onUndo: () => void;
  onResearch: (question: string) => void;
}) {
  switch (item.kind) {
    case "did":
      return (
        <p className="flex flex-wrap items-center gap-2 rounded-lg border border-emerald-600/30 bg-emerald-600/5 px-2 py-1.5 text-xs">
          <span className={item.undone ? "line-through opacity-60" : ""}>{item.text}</span>
          {item.undo &&
            (item.undone ? (
              <span className="text-muted-foreground">Undone.</span>
            ) : (
              <button
                type="button"
                onClick={onUndo}
                className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
              >
                <Undo2 aria-hidden="true" className="size-3" /> Undo
              </button>
            ))}
        </p>
      );
    case "research":
      return (
        <div className="space-y-2 rounded-lg border border-amber-500/40 bg-amber-500/5 p-2">
          <p className="flex items-center gap-1.5 text-xs font-semibold">
            <FlaskConical aria-hidden="true" className="size-3.5" /> Researched, not tested: {item.topic}
          </p>
          <ul className="space-y-1.5">
            {item.claims.map((c) => (
              <li key={c.id}>
                {c.text} <TagChip tag={c.tag} />
                {c.check !== "confirmed" && <span className="text-xs text-muted-foreground"> (not confirmed)</span>}
                {c.sources.length > 0 && (
                  <span className="block text-xs">
                    {c.sources.slice(0, 2).map((x) => (
                      <a
                        key={x.url}
                        href={quoteLink(x.url, x.quote)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mr-2 text-muted-foreground underline underline-offset-2"
                      >
                        {x.title || new URL(x.url).hostname}
                      </a>
                    ))}
                  </span>
                )}
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">
            Not added to the guide. Check the sources before relying on it.
          </p>
        </div>
      );
    case "user":
      return (
        <p className="ml-6 rounded-lg bg-muted px-3 py-2 whitespace-pre-wrap">
          {item.image && <span className="mb-1 block text-xs text-muted-foreground">Screenshot attached</span>}
          {item.text}
        </p>
      );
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
                  <a href={c.href ?? `#claim-${c.id}`} className="hover:underline">
                    [{i + 1}] {c.text}
                  </a>{" "}
                  <TagChip tag={c.tag} />
                </li>
              ))}
            </ol>
          )}
          {item.draft && <DraftBox title="Draft (you send it)" text={item.draft} />}
          {item.research && (
            <Button size="sm" variant="outline" disabled={busy} onClick={() => onResearch(item.research!)}>
              <FlaskConical aria-hidden="true" /> Research it (about 30 to 60 s, checked against sources)
            </Button>
          )}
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
            <Button size="sm" variant="outline" disabled={busy} onClick={onAsk}>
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
 * Right column at xl; a bottom sheet below that. Opened from the site
 * header's "Ask the copilot", a step's "Stuck?" or the guide's "Ask a
 * question". Exactly one panel is mounted, so a request is sent once.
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

"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { cleanAnswers, currentStep, stepsFor, type Answers } from "@/lib/lab/path";
import { cleanInputs, fillValues, type Filled, type LabInputs } from "@/lib/lab/templates";
import type { LabGuide, LabStep } from "@/lib/schema/guide-v2";
import { registerCopilotOpener } from "@/components/site/copilot-bridge";
import { usePersistent } from "./use-persistent";
import type { StepTiming, Took } from "@/lib/lab/timing";

/**
 * Everything the timeline page shares: the path, the developer's details,
 * progress, which steps are open, and requests to the copilot. Choices,
 * details and progress stay in this browser (localStorage); nothing is sent
 * anywhere unless the developer asks the copilot.
 */
const NO_DONE: string[] = [];
const NOTHING_STORED = null;
/** Side panels: "On this page" starts open, the copilot closed, so the guide gets the room. */
const DEFAULT_UI = { toc: true };

export interface CopilotRequest {
  /** Empty: open the copilot on the step and wait for the developer ("Stuck?"). */
  text: string;
  stepId?: string;
  /** Already checked against the known problems: go straight to the model. */
  direct?: boolean;
}

interface LabState {
  guide: LabGuide;
  /** The reader's answers to the guide's questions, with the derived rating. */
  choice: Answers;
  setChoice: (a: Answers) => void;
  /** The reader has answered (or kept) the questions before, in this browser. */
  answered: boolean;
  inputs: LabInputs;
  setInputs: (i: LabInputs) => void;
  /** Values for {{placeholders}}: the inputs plus derived values and the chosen scopes. */
  filled: Filled;
  /** Steps on the chosen path, in order. */
  steps: LabStep[];
  number: Map<string, number>;
  done: string[];
  toggleDone: (id: string) => void;
  /** Mark done and move on to the next unfinished step. */
  confirm: (id: string) => void;
  /** The first step not done: the one the page focuses on. */
  current?: string;
  isOpen: (id: string) => boolean;
  setOpen: (id: string, open: boolean) => void;
  expandAll: () => void;
  collapseAll: () => void;
  /** "Stuck?" on a step: open the copilot on that step, with its known problems. */
  helpWith: (stepId: string) => void;
  /** Open a step and scroll to it. */
  goTo: (id: string) => void;
  /** The copilot panel registers here; returns the unregister function. */
  registerCopilot: (fn: (r: CopilotRequest) => void) => () => void;
  ask: (text: string, stepId?: string, direct?: boolean) => void;
  copilotOpen: boolean;
  setCopilotOpen: (open: boolean) => void;
  tocOpen: boolean;
  setTocOpen: (open: boolean) => void;
  /** A link that restores this progress on another device. */
  shareUrl: () => string;
  /** Claims whose quoted source no longer has the quote, and when that was checked. */
  sourceChanged: { ids: ReadonlySet<string>; checkedOn: string | null };
  /** What developers reported about each step's time, and the steps this browser reported. */
  timing: Record<string, StepTiming>;
  timed: readonly string[];
  reportTiming: (stepId: string, took: Took, amount?: number) => Promise<boolean>;
}

const Ctx = createContext<LabState | null>(null);

export function useLab(): LabState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useLab outside LabProvider");
  return v;
}

export function LabProvider({
  guide,
  children,
  defaultOpen = false,
}: {
  guide: LabGuide;
  children: ReactNode;
  /** Open every step at first (tests, print); otherwise only the current one. */
  defaultOpen?: boolean;
}) {
  const [storedAnswers, setStored] = usePersistent<unknown>(`lab:${guide.slug}:answers`, NOTHING_STORED);
  const [storedInputs, setInputs] = usePersistent<unknown>(`lab:${guide.slug}:fields`, NOTHING_STORED);
  const [done, setDone] = usePersistent<string[]>(`lab:${guide.slug}:done`, NO_DONE);
  /** Explicit open/closed per step; otherwise only the current step is open. */
  const [override, setOverride] = useState<Record<string, boolean>>({});
  const [stored, setUi] = usePersistent<{ toc: boolean; copilot?: boolean }>("lab:ui", DEFAULT_UI);
  // The sidebar choice is remembered; the copilot always starts closed when a guide opens.
  const [copilotOpen, setCopilotOpen] = useState(false);
  const ui = { toc: stored.toc !== false };
  /** The mounted copilot panel, and a request waiting for one (the sheet mounts on open). */
  const copilot = useRef<((r: CopilotRequest) => void) | null>(null);
  const pending = useRef<CopilotRequest | null>(null);
  const registerCopilot = useCallback((fn: (r: CopilotRequest) => void) => {
    copilot.current = fn;
    const waiting = pending.current;
    pending.current = null;
    if (waiting) fn(waiting);
    return () => {
      if (copilot.current === fn) copilot.current = null;
    };
  }, []);

  // Stored values are checked against the guide, so an old or edited entry can't break the page.
  const choice = useMemo(() => cleanAnswers(guide, storedAnswers), [guide, storedAnswers]);
  const inputs = useMemo(() => cleanInputs(guide, storedInputs), [guide, storedInputs]);
  const filled = useMemo(() => fillValues(guide, inputs, choice), [guide, inputs, choice]);
  const steps = useMemo(() => stepsFor(guide, choice).flatMap((p) => p.steps), [guide, choice]);
  const number = useMemo(() => new Map(steps.map((s, i) => [s.id, i + 1])), [steps]);
  const current = currentStep(steps, done);

  const scrollTo = (id: string) =>
    requestAnimationFrame(() =>
      document.getElementById(`step-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );

  const goTo = useCallback((id: string) => {
    setOverride((o) => ({ ...o, [id]: true }));
    scrollTo(id);
  }, []);

  const confirm = (id: string) => {
    const next = currentStep(steps, [...done, id]);
    setDone(done.includes(id) ? done : [...done, id]);
    setOverride((o) => {
      const rest = { ...o };
      delete rest[id];
      return next ? { ...rest, [next]: true } : rest;
    });
    if (next) scrollTo(next);
  };

  // The last source check: which quotes are no longer on their pages (f1). Fetched here so pages stay static.
  const [sourceChanged, setSourceChanged] = useState<LabState["sourceChanged"]>({
    ids: new Set(),
    checkedOn: null,
  });
  useEffect(() => {
    let live = true;
    fetch(`/api/guides/${guide.slug}/health`)
      .then((r) => (r.ok ? r.json() : null))
      .then((h: { checkedOn: string | null; changed: string[] } | null) => {
        if (live && h?.checkedOn) setSourceChanged({ ids: new Set(h.changed), checkedOn: h.checkedOn });
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [guide.slug]);

  // "How long did this take you?": everyone's reports, and which steps this browser has reported.
  const [timing, setTiming] = useState<Record<string, StepTiming>>({});
  const [timed, setTimed] = usePersistent<string[]>(`lab:${guide.slug}:timed`, NO_DONE);
  useEffect(() => {
    let live = true;
    fetch(`/api/guides/${guide.slug}/timing`)
      .then((r) => (r.ok ? r.json() : null))
      .then((t: Record<string, StepTiming> | null) => {
        if (live && t) setTiming(t);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [guide.slug]);
  const reportTiming = async (stepId: string, took: Took, amount?: number) => {
    const res = await fetch(`/api/guides/${guide.slug}/timing`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ stepId, took, ...(amount !== undefined ? { amount } : {}) }),
    }).catch(() => null);
    if (!res?.ok) return false;
    setTimed([...timed.filter((x) => x !== stepId), stepId]);
    setTiming((all) => {
      const t = all[stepId] ?? { less: 0, about: 0, more: 0, withAmount: 0, average: null };
      const withAmount = t.withAmount + (amount !== undefined ? 1 : 0);
      const average =
        amount === undefined ? t.average : Math.round(((t.average ?? 0) * t.withAmount + amount) / withAmount);
      return { ...all, [stepId]: { ...t, [took]: t[took] + 1, withAmount, average } };
    });
    return true;
  };

  // The site header's "Ask the copilot" opens this page's copilot.
  useEffect(() => registerCopilotOpener(() => setCopilotOpen(true)), []);

  // A progress link (?done=a,b) restores progress once, then the URL is cleaned.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const shared = params.get("done");
    if (shared === null) return;
    const ids = shared.split(",").filter((id) => guide.phases.some((p) => p.steps.some((s) => s.id === id)));
    setDone(ids);
    params.delete("done");
    const q = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${q ? `?${q}` : ""}${window.location.hash}`);
  }, [guide, setDone]);

  // A link to #step-… or #claim-… inside a closed step opens it (and its evidence).
  useEffect(() => {
    const open = () => {
      const target = decodeURIComponent(window.location.hash.slice(1));
      if (!target) return;
      const el = document.getElementById(target);
      const stepId = el?.closest("li[id^='step-']")?.id.slice(5) ?? (target.startsWith("step-") ? target.slice(5) : "");
      if (!stepId) return;
      setOverride((o) => ({ ...o, [stepId]: true }));
      requestAnimationFrame(() => {
        const node = document.getElementById(target);
        const details = node?.closest("details");
        if (details) details.open = true;
        node?.scrollIntoView({ block: "start" });
      });
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);

  function request(r: CopilotRequest) {
    if (copilot.current) copilot.current(r);
    else pending.current = r;
    setCopilotOpen(true);
  }

  const value: LabState = {
    sourceChanged,
    timing,
    timed,
    reportTiming,
    guide,
    choice,
    answered: storedAnswers !== NOTHING_STORED,
    // The rating is derived, so only the answers themselves are stored.
    setChoice: (a) => setStored(Object.fromEntries(Object.entries(a).filter(([k]) => k !== "rating"))),
    inputs,
    setInputs,
    filled,
    steps,
    number,
    done,
    toggleDone: (id) => setDone(done.includes(id) ? done.filter((d) => d !== id) : [...done, id]),
    confirm,
    current,
    isOpen: (id) => override[id] ?? (defaultOpen || id === current),
    setOpen: (id, open) => setOverride((o) => ({ ...o, [id]: open })),
    expandAll: () => setOverride(Object.fromEntries(steps.map((s) => [s.id, true]))),
    collapseAll: () => setOverride(Object.fromEntries(steps.map((s) => [s.id, false]))),
    goTo,
    registerCopilot,
    ask: (text, stepId, direct = false) => request({ text, ...(stepId ? { stepId } : {}), direct }),
    helpWith: (stepId) => request({ text: "", stepId }),
    copilotOpen,
    setCopilotOpen,
    tocOpen: ui.toc,
    setTocOpen: (toc) => setUi({ toc }),
    shareUrl: () => {
      const url = new URL(window.location.href);
      url.hash = current ? `step-${current}` : "";
      url.search = done.length ? `?done=${done.join(",")}` : "";
      return url.toString();
    },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

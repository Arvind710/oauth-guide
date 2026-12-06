"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { currentStep, DEFAULT_CHOICE, stepsFor, tierOf, type PathChoice } from "@/lib/lab/path";
import { DEFAULT_INPUTS, type LabInputs } from "@/lib/lab/templates";
import type { LabGuide, LabStep } from "@/lib/schema/guide-v2";
import { usePersistent } from "./use-persistent";

/**
 * Everything the timeline page shares: the path, the developer's details,
 * progress, which steps are open, and requests to the copilot. Choices,
 * details and progress stay in this browser (localStorage); nothing is sent
 * anywhere unless the developer asks the copilot.
 */
const NO_DONE: string[] = [];
const STORED_CHOICE = { account: DEFAULT_CHOICE.account, audience: DEFAULT_CHOICE.audience };
/** Side panels: "On this page" starts open, the copilot closed, so the guide gets the room. */
const DEFAULT_UI = { toc: true, copilot: false };

export interface CopilotRequest {
  text: string;
  stepId?: string;
  /** Already checked against the known problems: go straight to the model. */
  direct?: boolean;
}

interface LabState {
  guide: LabGuide;
  choice: PathChoice;
  setChoice: (c: Pick<PathChoice, "account" | "audience">) => void;
  inputs: LabInputs;
  setInputs: (i: LabInputs) => void;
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
  /** The step whose "Stuck?" help is open. */
  helpFor: string | null;
  setHelpFor: (id: string | null) => void;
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
  const [stored, setStored] = usePersistent(`lab:${guide.slug}:choice`, STORED_CHOICE);
  const [inputs, setInputs] = usePersistent<LabInputs>(`lab:${guide.slug}:inputs`, DEFAULT_INPUTS);
  const [done, setDone] = usePersistent<string[]>(`lab:${guide.slug}:done`, NO_DONE);
  /** Explicit open/closed per step; otherwise only the current step is open. */
  const [override, setOverride] = useState<Record<string, boolean>>({});
  const [helpFor, setHelpFor] = useState<string | null>(null);
  const [ui, setUi] = usePersistent("lab:ui", DEFAULT_UI);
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

  const choice: PathChoice = useMemo(
    () => ({ ...stored, tier: tierOf(guide, inputs.scopes) }),
    [stored, guide, inputs.scopes],
  );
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
    setHelpFor(null);
    setOverride((o) => {
      const rest = { ...o };
      delete rest[id];
      return next ? { ...rest, [next]: true } : rest;
    });
    if (next) scrollTo(next);
  };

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

  const value: LabState = {
    guide,
    choice,
    setChoice: (c) => setStored({ account: c.account, audience: c.audience }),
    inputs,
    setInputs,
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
    helpFor,
    setHelpFor,
    goTo,
    registerCopilot,
    ask: (text, stepId, direct = false) => {
      const r: CopilotRequest = { text, ...(stepId ? { stepId } : {}), direct };
      if (copilot.current) copilot.current(r);
      else pending.current = r;
      if (!ui.copilot) setUi({ ...ui, copilot: true });
    },
    copilotOpen: ui.copilot,
    setCopilotOpen: (copilot) => setUi({ ...ui, copilot }),
    tocOpen: ui.toc,
    setTocOpen: (toc) => setUi({ ...ui, toc }),
    shareUrl: () => {
      const url = new URL(window.location.href);
      url.hash = current ? `step-${current}` : "";
      url.search = done.length ? `?done=${done.join(",")}` : "";
      return url.toString();
    },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

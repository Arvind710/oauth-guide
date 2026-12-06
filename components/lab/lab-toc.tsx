"use client";

import { AlertTriangle, CheckCircle2, PanelLeftClose } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "cn";
import { stepsFor } from "@/lib/lab/path";
import { useLab } from "./lab-context";
import { questionsTitle } from "./path-picker";

const TOP = [
  { id: "path", title: "Questions" },
  { id: "glance", title: "Your guide at a glance" },
  { id: "before", title: "Have these ready" },
  { id: "details", title: "Your app's details" },
];

/**
 * "On this page": the page's parts, then every step on the chosen path by
 * phase, with done ticks and blocker marks. The part in view is highlighted
 * (scroll-spy), and the step you are on is marked.
 */
export function LabToc() {
  const { guide, choice, done, current, setTocOpen } = useLab();
  const phases = stepsFor(guide, choice);
  const ids = [...TOP.map((t) => t.id), ...phases.flatMap((p) => p.steps.map((s) => `step-${s.id}`))];
  const active = useScrollSpy(ids);
  let n = 0;
  return (
    <nav aria-label="On this page" className="hidden lg:block">
      <div className="sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto pr-1 text-sm">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">On this page</p>
          <button
            type="button"
            onClick={() => setTocOpen(false)}
            className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            aria-label="Close On this page"
            title="Close"
          >
            <PanelLeftClose className="size-4" aria-hidden="true" />
          </button>
        </div>
        <ul className="space-y-1">
          {TOP.map((t) => (
            <li key={t.id}>
              <TocLink href={`#${t.id}`} active={active === t.id}>
                {t.id === "path" ? questionsTitle(guide.questions.length) : t.title}
              </TocLink>
            </li>
          ))}
        </ul>
        {phases.map((p, pi) => (
          <div key={p.id} className="mt-3">
            <p className="text-xs font-semibold text-muted-foreground">
              {pi + 1}. {p.title}
            </p>
            <ul className="mt-1 space-y-0.5 border-l pl-2">
              {p.steps.map((s) => {
                n++;
                const isDone = done.includes(s.id);
                return (
                  <li key={s.id}>
                    <TocLink href={`#step-${s.id}`} active={active === `step-${s.id}`} current={s.id === current}>
                      <span className="w-5 shrink-0 text-muted-foreground tabular-nums">
                        {isDone ? <CheckCircle2 className="size-3.5 text-emerald-600" aria-label="done" /> : `${n}.`}
                      </span>
                      <span className={cn("min-w-0", isDone && "text-muted-foreground")}>{s.short}</span>
                      {s.pitfalls.some((x) => x.blocker) && (
                        <AlertTriangle
                          className="ml-auto size-3 shrink-0 text-rose-600"
                          aria-label="has a known blocker"
                        />
                      )}
                    </TocLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </nav>
  );
}

function TocLink({
  href,
  active,
  current,
  children,
}: {
  href: string;
  active: boolean;
  current?: boolean;
  children: React.ReactNode;
}) {
  return (
    <a
      href={href}
      aria-current={active ? "location" : undefined}
      className={cn(
        "flex items-center gap-1 rounded px-1.5 py-0.5 text-muted-foreground hover:bg-muted hover:text-foreground",
        active && "bg-muted font-medium text-foreground",
        current && "ring-1 ring-primary/40",
      )}
    >
      {children}
      {current && <span className="sr-only"> (you are here)</span>}
    </a>
  );
}

/** The last element (in page order) whose top has passed the sticky header. */
function useScrollSpy(ids: string[]): string | undefined {
  const [active, setActive] = useState<string>();
  const key = ids.join(",");
  useEffect(() => {
    const els = key
      .split(",")
      .map((id) => document.getElementById(id))
      .filter((e): e is HTMLElement => !!e);
    if (!els.length) return;
    const update = () => {
      let hit: string | undefined;
      for (const el of els) if (el.getBoundingClientRect().top <= 140) hit = el.id;
      setActive(hit ?? els[0].id);
    };
    const io = new IntersectionObserver(update, { rootMargin: "-120px 0px -60% 0px", threshold: [0, 1] });
    els.forEach((el) => io.observe(el));
    window.addEventListener("scroll", update, { passive: true });
    update();
    return () => {
      io.disconnect();
      window.removeEventListener("scroll", update);
    };
  }, [key]);
  return active;
}

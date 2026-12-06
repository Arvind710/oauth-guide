"use client";

import { isStepDone } from "@/lib/copilot/navigator";
import { doThisNext } from "@/lib/rules/do-this-next";
import type { JourneyState } from "@/lib/schema/guide";
import { useNavigator } from "./navigator-context";

/** "Do this next" for the developer's journey state (A24); the guide's default until they say where they are. */
export function DoThisNextText({ fallback }: { fallback: string }) {
  const nav = useNavigator();
  if (!nav?.state.at && !nav?.state.done.length) return <>{fallback}</>;
  return <>{doThisNext(nav.guide, nav.state.at, new Set(nav.state.done))}</>;
}

/** A step or Start-now item that greys out when done, with a "Done" toggle. */
export function DoneItem({
  id,
  journeyState,
  className,
  children,
}: {
  id: string;
  journeyState?: JourneyState;
  className: string;
  children: React.ReactNode;
}) {
  const nav = useNavigator();
  // Start-now items have no journey state: only an explicit "Done" greys them.
  const done = !!nav && (journeyState ? isStepDone({ id, journeyState }, nav.state) : nav.state.done.includes(id));
  return (
    <li id={`step-${id}`} data-done={done || undefined} className={`${className} data-done:opacity-60`}>
      {nav && (
        <label className="float-right ml-2 inline-flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={nav.state.done.includes(id)}
            onChange={() => nav.toggleDone(id)}
            className="size-3.5 accent-primary"
          />
          Done
        </label>
      )}
      {children}
    </li>
  );
}

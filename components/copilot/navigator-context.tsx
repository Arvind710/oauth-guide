"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { cleanState, fromQuery, STATE_INFO, storageKey, toQuery, type NavState } from "@/lib/copilot/navigator";
import type { Guide, JourneyState } from "@/lib/schema/guide";

/**
 * Journey navigator state in the browser (A32). A progress URL
 * (`?at=S8&done=…`) wins over localStorage, so a shared link restores the
 * same view in a fresh browser. Nothing here is sent to the server except
 * with a copilot message, where it is used and not stored.
 */
interface NavContext {
  guide: Guide;
  state: NavState;
  setAt: (at: JourneyState | undefined) => void;
  setState: (s: NavState) => void;
  toggleDone: (id: string) => void;
  shareUrl: () => string;
}

const Ctx = createContext<NavContext | null>(null);
export const useNavigator = () => useContext(Ctx);

export function NavigatorProvider({ guide, children }: { guide: Guide; children: React.ReactNode }) {
  const [state, setRaw] = useState<NavState>({ done: [] });
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    let initial: NavState = { done: [] };
    if (params.has("at") || params.has("done")) initial = fromQuery(params, guide);
    else
      try {
        initial = cleanState(JSON.parse(localStorage.getItem(storageKey(guide.slug)) ?? "{}"), guide);
      } catch {
        /* unreadable storage: start fresh */
      }
    setRaw(initial); // eslint-disable-line react-hooks/set-state-in-effect -- hydrate from browser-only storage
    setLoaded(true);
  }, [guide]);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(storageKey(guide.slug), JSON.stringify(state));
    } catch {
      /* storage full or blocked: progress just isn't remembered */
    }
  }, [state, loaded, guide.slug]);

  useEffect(() => {
    if (!loaded) return;
    const ids = state.at ? STATE_INFO[state.at].sections : [];
    for (const el of document.querySelectorAll<HTMLElement>("section[data-section]"))
      el.dataset.highlight = String(ids.includes(el.id));
  }, [state.at, loaded]);

  const setState = useCallback((s: NavState) => setRaw(cleanState(s, guide)), [guide]);
  const value = useMemo<NavContext>(
    () => ({
      guide,
      state,
      setState,
      setAt: (at) => setState({ ...state, at }),
      toggleDone: (id) =>
        setState({
          ...state,
          done: state.done.includes(id) ? state.done.filter((d) => d !== id) : [...state.done, id],
        }),
      shareUrl: () => {
        const q = toQuery(state);
        return `${window.location.origin}${window.location.pathname}${q ? `?${q}` : ""}`;
      },
    }),
    [guide, state, setState],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * State kept in localStorage, safe for server rendering: the server and the
 * first client render use `initial`, then the stored value takes over.
 */
const listeners = new Set<() => void>();
const cache = new Map<string, { raw: string | null; value: unknown }>();

function subscribe(fn: () => void) {
  listeners.add(fn);
  window.addEventListener("storage", fn);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", fn);
  };
}

export function usePersistent<T>(key: string, initial: T): [T, (next: T) => void] {
  const read = useCallback((): T => {
    let raw: string | null = null;
    try {
      raw = window.localStorage.getItem(key);
    } catch {
      return initial;
    }
    const hit = cache.get(key);
    if (hit && hit.raw === raw) return hit.value as T;
    let value: T = initial;
    if (raw !== null) {
      try {
        value = { ...(initial as object), ...JSON.parse(raw) } as T;
        if (Array.isArray(initial)) value = JSON.parse(raw) as T;
      } catch {
        value = initial;
      }
    }
    cache.set(key, { raw, value });
    return value;
  }, [key, initial]);
  const value = useSyncExternalStore(subscribe, read, () => initial);
  const set = useCallback(
    (next: T) => {
      try {
        window.localStorage.setItem(key, JSON.stringify(next));
      } catch {
        /* storage full or blocked: keep working without persistence */
      }
      listeners.forEach((fn) => fn());
    },
    [key],
  );
  return [value, set];
}

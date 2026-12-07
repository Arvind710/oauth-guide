"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * State kept in localStorage (or, with `area: "session"`, in sessionStorage,
 * which lasts until the tab is closed), safe for server rendering: the server
 * and the first client render use `initial`, then the stored value takes over.
 */
export type StorageArea = "local" | "session";
const storage = (area: StorageArea) => (area === "session" ? window.sessionStorage : window.localStorage);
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

export function usePersistent<T>(key: string, initial: T, area: StorageArea = "local"): [T, (next: T) => void] {
  const read = useCallback((): T => {
    let raw: string | null = null;
    try {
      raw = storage(area).getItem(key);
    } catch {
      return initial;
    }
    const hit = cache.get(`${area}:${key}`);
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
    cache.set(`${area}:${key}`, { raw, value });
    return value;
  }, [key, initial, area]);
  const value = useSyncExternalStore(subscribe, read, () => initial);
  const set = useCallback(
    (next: T) => {
      try {
        storage(area).setItem(key, JSON.stringify(next));
      } catch {
        /* storage full or blocked: keep working without persistence */
      }
      listeners.forEach((fn) => fn());
    },
    [key, area],
  );
  return [value, set];
}

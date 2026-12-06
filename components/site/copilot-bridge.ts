"use client";

/**
 * Lets the site header open the copilot of the page below it. A guide page
 * with a copilot registers its opener; while one is registered, the header
 * shows "Ask the copilot" instead of the site links.
 */
let opener: (() => void) | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());

export function registerCopilotOpener(fn: () => void): () => void {
  opener = fn;
  notify();
  return () => {
    if (opener === fn) {
      opener = null;
      notify();
    }
  };
}

export const openCopilot = () => opener?.();
export const subscribeCopilot = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
export const hasCopilot = () => opener !== null;

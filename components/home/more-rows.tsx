"use client";

import { useState, type ReactNode } from "react";

/** The rest of a list, shown in place under the first rows; the toggle stays at the bottom. */
export function MoreRows({ count, children }: { count: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {open && <ul className="divide-y border-t">{children}</ul>}
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="w-full border-t px-3 py-2 text-left text-sm font-medium hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-ring"
      >
        {open ? "Show fewer" : `Show ${count} more`}
      </button>
    </>
  );
}

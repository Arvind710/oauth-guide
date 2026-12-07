"use client";

import Link from "next/link";
import { useEffect } from "react";

/** EC-R07: a server or render error. Shows the error ID (digest), never the stack. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <main className="mx-auto w-full max-w-xl space-y-4 px-6 py-20">
      <h1 className="text-2xl font-semibold">Something went wrong</h1>
      <p className="text-muted-foreground">
        This page failed to load. Try again; if it keeps failing, the guide is still available as Markdown at its
        address followed by <code>.md</code>.
      </p>
      {error.digest && (
        <p className="text-sm text-muted-foreground">
          Error ID: <code>{error.digest}</code>
        </p>
      )}
      <div className="flex gap-3">
        <button
          type="button"
          onClick={reset}
          className="rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          Try again
        </button>
        <Link href="/" className="rounded-md border px-3 py-2 text-sm">
          Go to the home page
        </Link>
      </div>
    </main>
  );
}

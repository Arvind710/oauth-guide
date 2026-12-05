export function GuideSkeleton() {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 px-6 py-12" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading guide…</span>
      <div className="h-4 w-48 animate-pulse rounded bg-muted" />
      <div className="h-9 w-3/4 animate-pulse rounded bg-muted" />
      <div className="h-24 animate-pulse rounded-xl bg-muted" />
      <div className="h-48 animate-pulse rounded-xl bg-muted" />
    </div>
  );
}

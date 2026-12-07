import Link from "next/link";

export const metadata = { title: "Not found", robots: { index: false } };

/** EC-R06: unknown guide, version or page. */
export default function NotFound() {
  return (
    <main className="mx-auto w-full max-w-xl space-y-4 px-6 py-20">
      <p className="text-sm text-muted-foreground">404</p>
      <h1 className="text-2xl font-semibold">We couldn&apos;t find that page</h1>
      <p className="text-muted-foreground">
        The guide, version or run may have moved or never existed. Search for the app on the home page: if there is no
        guide yet, the research agent can write one.
      </p>
      <Link href="/" className="inline-block rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground">
        Go to the home page
      </Link>
    </main>
  );
}

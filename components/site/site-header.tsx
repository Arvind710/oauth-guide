import Link from "next/link";
import { ThemeToggle } from "./theme-toggle";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/70">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:rounded focus:bg-background focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <div className="mx-auto flex h-14 max-w-[90rem] items-center justify-between px-4 sm:px-6">
        <Link href="/" className="font-semibold tracking-tight">
          oauth-path
        </Link>
        <nav aria-label="Site" className="flex items-center gap-1 text-sm">
          <Link href="/#guides" className="rounded px-2 py-1 text-muted-foreground hover:text-foreground">
            Guides
          </Link>
          <Link
            href="/#errors"
            className="site-error-lookup hidden rounded px-2 py-1 text-muted-foreground hover:text-foreground sm:inline"
          >
            Error lookup
          </Link>
          <Link href="/how-it-was-built" className="rounded px-2 py-1 text-muted-foreground hover:text-foreground">
            How it was built
          </Link>
          <a
            href="/llms.txt"
            className="hidden rounded px-2 py-1 text-muted-foreground hover:text-foreground sm:inline"
          >
            llms.txt
          </a>
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}

import Link from "next/link";
import { REPO_URL } from "@/lib/site";

/** Links for people who want to look under the hood: the build write-up, the code, and the agent endpoints. */
export function SiteFooter() {
  const link = "rounded hover:text-foreground hover:underline underline-offset-2";
  return (
    <footer className="mt-16 border-t">
      <nav
        aria-label="Footer"
        className="mx-auto flex max-w-[90rem] flex-wrap items-center gap-x-5 gap-y-2 px-4 py-6 text-sm text-muted-foreground sm:px-6"
      >
        <Link href="/how-it-was-built" className={link}>
          How it was built
        </Link>
        <a href={REPO_URL} className={link} target="_blank" rel="noopener noreferrer">
          Source on GitHub
        </a>
        <a href="/llms.txt" className={link}>
          llms.txt
        </a>
        <span>
          MCP: <code className="font-mono text-xs">/api/mcp</code>
        </span>
      </nav>
    </footer>
  );
}

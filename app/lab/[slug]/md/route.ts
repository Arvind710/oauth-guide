import { loadLabGuide } from "@/lib/lab/load";
import { renderLabMarkdown } from "@/lib/lab/markdown";
import { DEFAULT_CHOICE, tierOf } from "@/lib/lab/path";
import { DEFAULT_INPUTS } from "@/lib/lab/templates";
import { siteUrl } from "@/lib/site";

/**
 * GET /lab/{slug}.md (rewritten here in next.config.ts): the timeline guide
 * as Markdown for assistants and coding agents, with the default path and
 * example details (the page's "Copy page" uses the reader's own). `?runbook`
 * returns only the agent runbook. Not indexed, like the page.
 */
export function GET(request: Request, ctx: RouteContext<"/lab/[slug]/md">) {
  return ctx.params.then(({ slug }) => {
    const g = loadLabGuide(slug);
    if (!g)
      return new Response(`No guide for "${slug}".\n`, {
        status: 404,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    const runbook = new URL(request.url).searchParams.has("runbook");
    const choice = { ...DEFAULT_CHOICE, tier: tierOf(g, DEFAULT_INPUTS.scopes) };
    return new Response(renderLabMarkdown(g, choice, DEFAULT_INPUTS, { url: `${siteUrl()}/lab/${slug}`, runbook }), {
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Cache-Control": "public, max-age=0, s-maxage=300, stale-while-revalidate=3600",
        "X-Robots-Tag": "noindex",
      },
    });
  });
}

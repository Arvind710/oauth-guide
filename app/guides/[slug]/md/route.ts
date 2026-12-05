import { connection } from "next/server";
import { loadGuide, loadGuideVersion } from "@/lib/guides";
import { renderMarkdown } from "@/lib/render/markdown";
import { siteUrl } from "@/lib/site";

/**
 * GET /guides/{slug}.md (rewritten here in next.config.ts): the guide as
 * Markdown for coding agents and assistants (A7, A29, persona B). `?v=`
 * selects a version (permalink).
 */
export async function GET(request: Request, ctx: RouteContext<"/guides/[slug]/md">) {
  await connection();
  const { slug } = await ctx.params;
  const version = new URL(request.url).searchParams.get("v");
  const loaded = version ? await loadGuideVersion(slug, version) : await loadGuide(slug);
  if (!loaded)
    return new Response(`No guide for "${slug}".\n`, {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  return new Response(renderMarkdown(loaded.guide, { baseUrl: siteUrl(), source: loaded.source }), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, max-age=0, s-maxage=300, stale-while-revalidate=3600",
    },
  });
}

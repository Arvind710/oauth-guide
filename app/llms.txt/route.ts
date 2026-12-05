import { connection } from "next/server";
import { listGuides } from "@/lib/guides";
import { renderLlmsTxt } from "@/lib/render/llms";
import { siteUrl } from "@/lib/site";

/** GET /llms.txt: the site index for language models (A29, llmstxt.org format). */
export async function GET() {
  await connection();
  return new Response(renderLlmsTxt(await listGuides(), siteUrl()), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=0, s-maxage=300, stale-while-revalidate=3600",
    },
  });
}

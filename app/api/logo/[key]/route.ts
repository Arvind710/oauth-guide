import { connection } from "next/server";
import { upstreamFor } from "@/lib/logo";

const MAX_BYTES = 256 * 1024;

/**
 * An app's logo (A44), fetched on the server so a visitor's browser only ever
 * talks to this site. The key is checked against a fixed form (a Google
 * product or a domain); the CDN keeps each logo for 30 days. Any failure is a
 * 404, and the page shows the app's first letter instead.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ key: string }> }) {
  await connection();
  const { key } = await params;
  const url = upstreamFor(key);
  const miss = () =>
    new Response("Not found", { status: 404, headers: { "cache-control": "public, max-age=3600, s-maxage=86400" } });
  if (!url) return miss();
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000), redirect: "follow", cache: "no-store" });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !/^image\/(png|x-icon|vnd\.microsoft\.icon|jpeg|webp|gif)$/.test(type.split(";")[0])) return miss();
    const body = await res.arrayBuffer();
    if (body.byteLength === 0 || body.byteLength > MAX_BYTES) return miss();
    return new Response(body, {
      headers: {
        "content-type": type,
        "cache-control": "public, max-age=86400, s-maxage=2592000, stale-while-revalidate=604800",
        "x-content-type-options": "nosniff",
      },
    });
  } catch {
    return miss();
  }
}

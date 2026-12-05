import type { NextRequest } from "next/server";
import { lookupError } from "@/lib/error-lookup";
import { store } from "@/lib/store";

/**
 * GET /api/errors?q=<pasted error>: error lookup (A23). Read-only and free:
 * no model call, so no rate limit (A10).
 */
export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim();
  if (!q) return Response.json({ error: "Paste an error message to look up." }, { status: 400 });
  if (q.length > 1000) return Response.json({ error: "Use at most 1,000 characters." }, { status: 400 });
  const hits = await lookupError(q, store());
  return Response.json({ query: q, hits }, { headers: { "Cache-Control": "no-store" } });
}

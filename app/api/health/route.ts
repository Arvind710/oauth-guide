import { connection } from "next/server";
import { env, hasAnthropic, hasComposio, hasRedis } from "@/lib/env";

/**
 * Dependency health for the demo runbook (architecture §15). Reports booleans
 * only: never a variable's value.
 */
export async function GET() {
  await connection(); // evaluate per request, not at build time
  const e = env();
  return Response.json(
    {
      status: "ok",
      anthropic: hasAnthropic(e),
      redis: hasRedis(e),
      ipHashSalt: e.IP_HASH_SALT !== undefined,
      composio: hasComposio(e),
      mode: hasAnthropic(e) ? (hasRedis(e) ? "full" : "local-generation") : "read-only",
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

import { readFileSync } from "node:fs";
import path from "node:path";
import type { ProbeFetch } from "./probes";
import type { ModelClient } from "./anthropic";

/**
 * Development only: AGENT_REPLAY=github (a file in tests/fixtures/runs) makes
 * every run replay that recording at a watchable pace, so the run view can be
 * checked without paying for a run. Never active in production builds.
 */
export function devReplay(): { model: ModelClient; probeGet: ProbeFetch } | undefined {
  const name = process.env.AGENT_REPLAY;
  if (process.env.NODE_ENV === "production" || !name || !/^[\w-]+$/.test(name)) return undefined;
  const rec = JSON.parse(
    readFileSync(path.join(process.cwd(), "tests", "fixtures", "runs", `${name}.json`), "utf8"),
  ) as {
    calls: Record<string, { responses: { content: unknown[] }[] }>;
    probes: Record<string, { status: number; body: string }>;
  };
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  return {
    model: {
      async call(c) {
        const r = rec.calls[c.key];
        if (!r) throw new Error(`No recorded response for ${c.key}`);
        await wait(2500);
        for (const m of r.responses)
          for (const b of m.content) {
            c.onBlock?.(b as never);
            if ((b as { type: string }).type === "server_tool_use") await wait(1800);
          }
        return r as never;
      },
    },
    probeGet: async (url) => {
      const r = rec.probes[url];
      if (!r || r.status === -1) throw new Error(`No recorded probe for ${url}`);
      return { url, ...r };
    },
  };
}

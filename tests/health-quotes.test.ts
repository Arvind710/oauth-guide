import { describe, expect, it } from "vitest";
import { checkGuideQuotes, readQuoteHealth, refreshQuoteHealth } from "@/lib/health/quotes";
import { loadLabGuide } from "@/lib/lab/load";
import { MemoryStore } from "@/lib/store/memory";

const g = loadLabGuide("github")!;
const claims = g.phases.flatMap((p) => p.steps.flatMap((s) => s.claims));
const quoted = claims.find((c) => c.sources.some((s) => s.quote && !s.url.includes("oauth-guide")))!;

describe("source check (f1)", () => {
  it("flags a claim whose quote is gone, and counts unreadable pages apart", async () => {
    const target = quoted.sources.find((s) => !s.url.includes("oauth-guide"))!.url.split("#")[0];
    const h = await checkGuideQuotes(
      g,
      async (url) => (url === target ? "a page that now says something else entirely ".repeat(20) : null),
      "2026-12-07",
    );
    expect(h.changed).toContain(quoted.id);
    expect(h.unreadable).toBeGreaterThan(0);
    expect(h.checkedOn).toBe("2026-12-07");
  });

  it("does nothing without persistent storage", async () => {
    const s = new MemoryStore();
    expect(await refreshQuoteHealth(s, g)).toBeNull();
    expect(await readQuoteHealth(s, "github")).toBeNull();
  });
});

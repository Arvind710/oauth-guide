import { describe, expect, it } from "vitest";
import { MemoryStore } from "@/lib/store/memory";
import { keys } from "@/lib/store/keys";
import { generatedGuides, loadGuide } from "@/lib/guides";
import { freshGuide } from "@/lib/agent/pipeline";
import { hasWithdrawn, isWithdrawnVersion } from "@/lib/withdrawn";

const guide = (generatedAt: string) => ({
  slug: "amplitude",
  version: "01M98V8MGZ3YN4RQ1VEDMWFXBB",
  resolved: { product: "Amplitude", provider: "Amplitude" },
  meta: { generatedAt },
});

describe("withdrawn guide versions", () => {
  it("hide versions made before the date, keep later ones", () => {
    expect(hasWithdrawn("amplitude~1a2b3c4d")).toBe(true);
    expect(isWithdrawnVersion("amplitude", "2026-12-07T18:13:00Z")).toBe(true);
    expect(isWithdrawnVersion("amplitude", "2026-12-08T09:00:00Z")).toBe(false);
    expect(isWithdrawnVersion("slack", "2026-12-07T18:13:00Z")).toBe(false);
  });
  it("are neither served, listed nor reused for a search", async () => {
    const s = new MemoryStore();
    await s.set(keys.guideLatest("amplitude"), "v1");
    await s.set(keys.guideVersion("amplitude", "v1"), guide("2026-12-07T18:13:00Z"));
    expect(await loadGuide("amplitude", s)).toBeNull();
    expect(await freshGuide(s, "amplitude", new Date("2026-12-07T19:00:00Z"))).toBeNull();
    expect((await generatedGuides(s)).some((g) => g.slug === "amplitude")).toBe(false);
  });
});

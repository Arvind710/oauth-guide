import { describe, expect, it } from "vitest";
import { MemoryStore } from "@/lib/store/memory";
import { keys } from "@/lib/store/keys";
import { generatedGuides, loadGuide } from "@/lib/guides";
import { isWithdrawn } from "@/lib/withdrawn";

describe("withdrawn guides", () => {
  it("are neither served nor listed, and a search says so", async () => {
    expect(isWithdrawn("amplitude")).toBe(true);
    expect(isWithdrawn("amplitude~1a2b3c4d")).toBe(true);
    const s = new MemoryStore();
    await s.set(keys.guideLatest("amplitude"), "v1");
    expect(await loadGuide("amplitude", s)).toBeNull();
    expect((await generatedGuides(s)).some((g) => g.slug === "amplitude")).toBe(false);
    const { POST } = await import("@/app/api/runs/route");
    const res = await POST(
      new Request("http://x/api/runs", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ query: "Amplitude", inputs: {} }),
      }),
    );
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/being rewritten/);
  });
});

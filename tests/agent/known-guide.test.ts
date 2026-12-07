import { describe, expect, it } from "vitest";
import { knownGuideFor } from "@/lib/agent/known-guide";

describe("home bar: tested apps open their tested guide", () => {
  it.each([
    ["Gmail", "gmail"],
    ["notion", "notion"],
    ["GitHub", "github"],
    ["https://www.notion.so/", "notion"],
    ["notion.so", "notion"],
    ["https://developers.notion.com/docs/authorization", "notion"],
    ["https://shopify.dev/docs/apps", "shopify"],
    ["admin.shopify.com", "shopify"],
    ["https://github.com/settings/developers", "github"],
    ["https://developers.google.com/workspace/gmail/api/auth/scopes", "gmail"],
  ])("%s → %s", (q, slug) => expect(knownGuideFor(q)).toBe(slug));

  it.each([
    "Asana",
    "https://asana.com",
    "https://developers.google.com/drive",
    "Microsoft Teams",
    "notion clone",
    "github.io.evil.example",
  ])("%s runs research", (q) => expect(knownGuideFor(q)).toBeUndefined());
});

describe("POST /api/runs", () => {
  it("answers a tested app with its guide's address, without starting a run", async () => {
    const { POST } = await import("@/app/api/runs/route");
    const res = await POST(
      new Request("http://x/api/runs", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ query: "https://www.notion.so/", inputs: {} }),
      }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ url: "/guides/notion", tested: true });
  });

  it("answers an app with a guide from the last 7 days with that guide's address", async () => {
    const { POST } = await import("@/app/api/runs/route");
    const { store } = await import("@/lib/store");
    const { keys } = await import("@/lib/store/keys");
    const s = store();
    await s.set(keys.guideLatest("acmecorp"), "v1");
    await s.set(keys.guideVersion("acmecorp", "v1"), { meta: { generatedAt: new Date().toISOString() } });
    const post = (body: object) =>
      POST(
        new Request("http://x/api/runs", {
          method: "POST",
          headers: { "content-type": "application/json", accept: "application/json" },
          body: JSON.stringify({ inputs: {}, ...body }),
        }),
      );
    const res = await post({ query: "Acmecorp" });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ url: "/guides/acmecorp", cached: true });
    // Regenerating still starts a run.
    expect((await (await post({ query: "Acmecorp", regenerate: true })).json()).cached).toBeUndefined();
  });
});

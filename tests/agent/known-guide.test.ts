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
});

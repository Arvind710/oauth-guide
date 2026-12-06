import { describe, expect, it, vi } from "vitest";
import { loadGuide } from "@/lib/guides";
import { shareDescription, shareTitle } from "@/lib/share";

vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  connection: async () => undefined,
}));

const page = await import("@/app/guides/[slug]/page");
const image = await import("@/app/guides/[slug]/opengraph-image");

const props = (slug: string) => ({ params: Promise.resolve({ slug }) }) as never;

describe("link previews (A29)", () => {
  it("guide metadata carries the product + pattern title and the verdict line", async () => {
    const g = (await loadGuide("gmail"))!.guide;
    const m = await page.generateMetadata(props("gmail"));
    expect(m.openGraph).toMatchObject({ title: shareTitle(g), description: shareDescription(g), url: "/guides/gmail" });
    expect(m.twitter).toMatchObject({ card: "summary_large_image" });
    expect(String(shareDescription(g))).not.toMatch(/(Very hard)\.? \1/); // no repeated label
  });

  it("the preview image renders as a 1200×630 PNG", async () => {
    expect(image.size).toEqual({ width: 1200, height: 630 });
    const res = await image.default({ params: Promise.resolve({ slug: "github" }) });
    expect(res.headers.get("content-type")).toBe("image/png");
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect([...bytes.slice(1, 4)].map((b) => String.fromCharCode(b)).join("")).toBe("PNG");
  });
});

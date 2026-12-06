import { describe, expect, it, vi } from "vitest";
import { loadGuide, timelineOf } from "@/lib/guides";
import { shareDescription, shareTitle } from "@/lib/share";
import { V1_SLUG, withV1Fixture } from "../fixtures/samples-only";

vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  connection: async () => undefined,
}));

const page = await import("@/app/guides/[slug]/page");
const image = await import("@/app/guides/[slug]/opengraph-image");

const props = (slug: string) => ({ params: Promise.resolve({ slug }) }) as never;

withV1Fixture();

describe("link previews (A29)", () => {
  it("a generated guide previews with its timeline headline (A37); the v1 description has no repeated label", async () => {
    const g = (await loadGuide(V1_SLUG))!.guide;
    const t = timelineOf(g)!;
    const m = await page.generateMetadata(props(V1_SLUG));
    expect(m.openGraph).toMatchObject({ title: t.headline, description: t.tagline, url: `/guides/${V1_SLUG}` });
    expect(m.twitter).toMatchObject({ card: "summary_large_image" });
    expect(shareTitle(g)).toContain(g.resolved.product);
    expect(String(shareDescription(g))).not.toMatch(/(Very hard)\.? \1/); // no repeated label
  });

  it("a timeline guide previews with its headline and tagline", async () => {
    const m = await page.generateMetadata(props("gmail"));
    expect(m.openGraph).toMatchObject({
      title: "Let your users connect their Gmail to your app",
      url: "/guides/gmail",
    });
    expect(String(m.description)).toContain("make your first Gmail API call");
    const res = await image.default({ params: Promise.resolve({ slug: "gmail" }) });
    expect(res.headers.get("content-type")).toBe("image/png");
  });

  it("the preview image renders as a 1200×630 PNG", async () => {
    expect(image.size).toEqual({ width: 1200, height: 630 });
    const res = await image.default({ params: Promise.resolve({ slug: V1_SLUG }) });
    expect(res.headers.get("content-type")).toBe("image/png");
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect([...bytes.slice(1, 4)].map((b) => String.fromCharCode(b)).join("")).toBe("PNG");
  });
});

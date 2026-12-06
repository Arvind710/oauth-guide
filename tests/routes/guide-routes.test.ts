import { describe, expect, it, vi } from "vitest";
import { V1_SLUG, withSamplesOnlyData } from "../fixtures/samples-only";

vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  connection: async () => undefined,
}));

const { GET: markdown } = await import("@/app/guides/[slug]/md/route");
const { GET: llms } = await import("@/app/llms.txt/route");
const { GET: errors } = await import("@/app/api/errors/route");
const { fileGuides } = await import("@/lib/guides");
const { renderMarkdown } = await import("@/lib/render/markdown");
const { siteUrl } = await import("@/lib/site");
const { NextRequest } = await import("next/server");

const ctx = (slug: string) => ({ params: Promise.resolve({ slug }) });

withSamplesOnlyData();

describe("/guides/{slug}.md", () => {
  it("serves a generated guide in the timeline format; ?v= keeps the earlier format (A37)", async () => {
    const res = await markdown(new Request(`http://x/guides/${V1_SLUG}/md`), ctx(V1_SLUG));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    const sample = (await fileGuides()).find((f) => f.guide.slug === V1_SLUG)!;
    const md = await res.text();
    expect(md).toMatch(/^# Let your users connect/);
    expect(md).not.toMatch(/composio/i);
    const v1 = await markdown(new Request(`http://x/guides/${V1_SLUG}/md?v=${sample.guide.version}`), ctx(V1_SLUG));
    expect(await v1.text()).toBe(renderMarkdown(sample.guide, { baseUrl: siteUrl(), source: "sample" }));
  });

  it("serves a version with ?v=", async () => {
    const sample = (await fileGuides()).find((f) => f.guide.slug === "gmail")!;
    const res = await markdown(new Request(`http://x/guides/gmail/md?v=${sample.guide.version}`), ctx("gmail"));
    expect(await res.text()).toContain(`Version ${sample.guide.version}`);
  });

  it("serves a timeline guide's Markdown, and its agent runbook with ?runbook", async () => {
    const res = await markdown(new Request("http://x/guides/gmail/md"), ctx("gmail"));
    expect(res.status).toBe(200);
    const md = await res.text();
    expect(md).toMatch(/^# Let your users connect their Gmail to your app/);
    expect(md).toContain("/guides/gmail");
    expect(md).not.toMatch(/composio/i);
    const rb = await (await markdown(new Request("http://x/guides/gmail/md?runbook"), ctx("gmail"))).text();
    expect(rb).toContain("Rules for the agent");
  });

  it("404s for an unknown guide", async () => {
    const res = await markdown(new Request("http://x/guides/nope/md"), ctx("nope"));
    expect(res.status).toBe(404);
  });
});

describe("/llms.txt", () => {
  it("lists every guide as a Markdown link", async () => {
    const res = await llms();
    const text = await res.text();
    expect(text.startsWith("# oauth-guide\n\n> ")).toBe(true);
    expect(text).toContain(`(${siteUrl()}/guides/github.md)`);
    expect(text).toContain(`(${siteUrl()}/guides/gmail.md)`);
  });
});

describe("/api/errors", () => {
  it("requires a query", async () => {
    const res = await errors(new NextRequest("http://x/api/errors"));
    expect(res.status).toBe(400);
  });

  it("returns hits for a known error", async () => {
    const res = await errors(new NextRequest("http://x/api/errors?q=access_denied"));
    const body = (await res.json()) as { hits: unknown[] };
    expect(body.hits.length).toBeGreaterThan(0);
  });
});

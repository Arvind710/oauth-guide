import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { toTimeline } from "@/lib/agent/to-timeline";
import { timelineOf } from "@/lib/guides";
import { labSlugs, loadLabGuide } from "@/lib/lab/load";
import { brandDomain, logoKey, registrableDomain, upstreamFor } from "@/lib/logo";
import { Guide } from "@/lib/schema/guide";

vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  connection: async () => undefined,
}));
const { GET } = await import("@/app/api/logo/[key]/route");

describe("logo keys (A44)", () => {
  it("uses the registrable domain of a docs host", () => {
    expect(registrableDomain("docs.github.com")).toBe("github.com");
    expect(registrableDomain("api.slack.com")).toBe("slack.com");
    expect(registrableDomain("developer.xero.co.uk")).toBe("xero.co.uk");
    expect(registrableDomain("linear.app")).toBe("linear.app");
    expect(registrableDomain("unknown")).toBeUndefined();
    expect(registrableDomain("127.0.0.1")).toBeUndefined();
    expect(registrableDomain("http://evil.com/x")).toBeUndefined();
  });

  it("gives Google products their own icon and Microsoft products their own site", () => {
    expect(logoKey({ product: "Gmail", domain: "developers.google.com" })).toBe("g-gmail");
    expect(logoKey({ product: "Google Drive API", domain: "developers.google.com" })).toBe("g-drive");
    expect(logoKey({ product: "Microsoft Teams", domain: "learn.microsoft.com" })).toBe("teams.microsoft.com");
    expect(logoKey({ product: "Linear", domain: "linear.app" })).toBe("linear.app");
    expect(logoKey({ product: "Mystery" })).toBeUndefined();
  });

  it("only maps valid keys to an upstream URL", () => {
    expect(upstreamFor("g-gmail")).toMatch(/^https:\/\/www\.gstatic\.com\/.*gmail_2020q4_48dp\.png$/);
    expect(upstreamFor("g-youtube")).toMatch(/youtube_48dp\.png$/);
    expect(upstreamFor("g-notaproduct")).toBeUndefined();
    expect(upstreamFor("github.com")).toBe("https://www.google.com/s2/favicons?domain=github.com&sz=128");
    for (const bad of ["localhost", "169.254.169.254", "a/b.com", "x.com?y=1", "..", ""])
      expect(upstreamFor(bad)).toBeUndefined();
  });

  it("every tested guide and every recorded generated guide has a logo key", () => {
    for (const slug of labSlugs()) {
      const g = loadLabGuide(slug)!;
      expect(logoKey(g), slug).toBeTruthy();
    }
    const dir = path.join(process.cwd(), "data", "samples");
    for (const f of readdirSync(dir).filter((x) => x.endsWith(".json"))) {
      const g = Guide.parse(JSON.parse(readFileSync(path.join(dir, f), "utf8")));
      expect(logoKey(toTimeline(g)!), f).toBeTruthy();
    }
  });
});

describe("brand domain (Airtable's docs host was github.com)", () => {
  it("skips a docs host that is not the app, using the domain the guide cites most", () => {
    const cited = [
      "https://airtable.com/a",
      "https://airtable.com/b",
      "https://support.airtable.com/c",
      "https://github.com/Airtable/x",
    ];
    expect(brandDomain("Airtable", "github.com", cited)).toBe("airtable.com");
    expect(brandDomain("GitHub", "docs.github.com", cited)).toBe("docs.github.com");
    expect(brandDomain("Slack", "api.slack.com", cited)).toBe("api.slack.com");
    expect(brandDomain("Acme", "github.com", ["https://github.com/acme"])).toBeUndefined();
    expect(brandDomain("Acme", "unknown", ["https://acme.io/docs"])).toBe("acme.io");
  });
});

describe("stored timelines (saved before A44)", () => {
  it("get their domain from the research record", () => {
    const g = Guide.parse(JSON.parse(readFileSync(path.join(process.cwd(), "data", "samples", "github.json"), "utf8")));
    const old = { ...toTimeline(g)! };
    delete old.domain;
    const t = timelineOf({ ...g, timeline: old } as Guide)!;
    expect(t.domain).toBe(g.resolved.devDomain);
    expect(logoKey(t)).toBe("github.com");
  });
});

describe("/api/logo/[key]", () => {
  afterEach(() => vi.unstubAllGlobals());
  const call = (key: string) => GET(new Request(`http://x/api/logo/${key}`), { params: Promise.resolve({ key }) });

  it("refuses an invalid key without fetching", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect((await call("localhost")).status).toBe(404);
    expect(f).not.toHaveBeenCalled();
  });

  it("serves an image with long cache headers", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(new Uint8Array([137, 80, 78, 71]), { headers: { "content-type": "image/png" } })),
    );
    const res = await call("github.com");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("cache-control")).toMatch(/s-maxage=2592000/);
  });

  it("turns an upstream miss, a non-image or a network error into a 404", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("no", { status: 404 })),
    );
    expect((await call("github.com")).status).toBe(404);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("<html>", { headers: { "content-type": "text/html" } })),
    );
    expect((await call("github.com")).status).toBe(404);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("down");
      }),
    );
    expect((await call("github.com")).status).toBe(404);
  });
});

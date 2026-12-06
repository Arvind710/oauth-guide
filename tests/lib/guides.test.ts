import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fileGuides, generatedGuides, listGuides, loadGuide, loadGuideVersion, testedCards } from "@/lib/guides";
import type { Guide } from "@/lib/schema/guide";
import { keys } from "@/lib/store/keys";
import { MemoryStore } from "@/lib/store/memory";
import { withSamplesOnlyData } from "../fixtures/samples-only";

const V1 = "01M90000000000000000000001";
const V2 = "01M90000000000000000000002";

async function sample(slug: string): Promise<Guide> {
  const g = (await fileGuides()).find((f) => f.guide.slug === slug)?.guide;
  if (!g) throw new Error(`sample ${slug} missing`);
  return g;
}

async function persist(s: MemoryStore, g: Guide) {
  await s.set(keys.guideVersion(g.slug, g.version), g);
  await s.set(keys.guideLatest(g.slug), g.version);
  await s.sadd(keys.guideIndex, g.slug);
}

describe("guide loading", () => {
  withSamplesOnlyData();

  it("serves samples when nothing else exists (read-only mode)", async () => {
    const loaded = await loadGuide("github", new MemoryStore());
    expect(loaded?.source).toBe("sample");
  });

  it("prefers a live guide over a sample", async () => {
    const s = new MemoryStore();
    const live = { ...(await sample("github")), version: V1 };
    await persist(s, live);
    expect(await loadGuide("github", s)).toMatchObject({ source: "live", guide: { version: V1 } });
  });

  it("keeps a permalink after regeneration", async () => {
    const s = new MemoryStore();
    const base = await sample("gmail");
    await persist(s, { ...base, version: V1 });
    await persist(s, { ...base, version: V2 });
    expect((await loadGuide("gmail", s))?.guide.version).toBe(V2);
    expect((await loadGuideVersion("gmail", V1, s))?.guide.version).toBe(V1);
    expect(await loadGuideVersion("gmail", "01M9NOTAVERSION", s)).toBeNull();
  });

  it("rejects slugs that could escape the data folder", async () => {
    expect(await loadGuide("../package", new MemoryStore())).toBeNull();
    expect(await loadGuide("github/../../x", new MemoryStore())).toBeNull();
  });

  it("lists one entry per slug and leaves out tailored variants", async () => {
    const s = new MemoryStore();
    const g = await sample("github");
    await persist(s, { ...g, version: V1 });
    await persist(s, { ...g, slug: "github~0123abcd", version: V2 });
    await persist(s, { ...g, slug: "asana", version: V2, resolved: { ...g.resolved, product: "Asana" } });
    const list = await listGuides(s);
    expect(list.map((l) => `${l.slug}:${l.source}`)).toEqual([
      "asana:live",
      "github:live",
      "acme-code:sample",
      "gmail:sample",
    ]);
  });

  it("falls back to files when the store fails", async () => {
    const broken = new MemoryStore();
    broken.get = () => Promise.reject(new Error("down"));
    broken.smembers = () => Promise.reject(new Error("down"));
    expect((await loadGuide("github", broken))?.source).toBe("sample");
    expect((await listGuides(broken)).length).toBeGreaterThan(0);
  });
});

describe("library precedence", () => {
  // A temporary data folder, so the test never touches the committed library.
  let dir = "";
  beforeAll(() => {
    dir = mkdtempSync(path.join(tmpdir(), "oauth-guide-lib-"));
    symlinkSync(path.join(process.cwd(), "data", "samples"), path.join(dir, "samples"));
    mkdirSync(path.join(dir, "library"));
    process.env.GUIDE_DATA_DIR = dir;
  });
  afterAll(() => {
    delete process.env.GUIDE_DATA_DIR;
    rmSync(dir, { recursive: true, force: true });
  });

  it("a reviewed library guide wins over live and sample", async () => {
    const s = new MemoryStore();
    const g = await sample("gmail");
    await persist(s, { ...g, version: V1 });
    writeFileSync(path.join(dir, "library", "gmail.json"), JSON.stringify({ ...g, version: V2, origin: "library" }));
    expect(await loadGuide("gmail", s)).toMatchObject({ source: "library", guide: { version: V2 } });
    expect((await loadGuideVersion("gmail", V1, s))?.source).toBe("live");
  });
});

describe("the committed library", () => {
  it("lists the four timeline guides; Outlook, still in the earlier format, stays reachable but unlisted", async () => {
    const s = new MemoryStore();
    await persist(s, { ...(await sample("gmail")), slug: "outlook", version: V1 });
    const list = await listGuides(s);
    expect(list.map((l) => l.slug).sort()).toEqual(["github", "gmail", "notion", "shopify"]);
    expect((await loadGuide("outlook", s))?.source).toBe("library");
  });
});

describe("home page lists", () => {
  it("tested cards are the four timeline guides, each with two figures for the default answers", () => {
    const cards = testedCards();
    expect(cards.map((c) => c.slug)).toEqual(["github", "gmail", "notion", "shopify"]);
    for (const c of cards) {
      expect(c.figures.length).toBe(3);
      expect(c.firstMin[1]).toBeGreaterThan(0);
    }
  });
  it("generated guides leave out the tested library and Outlook", async () => {
    const s = new MemoryStore();
    const g = await sample("gmail");
    await persist(s, { ...g, slug: "asana", version: V2, resolved: { ...g.resolved, product: "Asana" } });
    await persist(s, { ...g, version: V1 });
    const slugs = (await generatedGuides(s)).map((x) => x.slug);
    expect(slugs).toContain("asana");
    expect(slugs).not.toContain("gmail");
    expect(slugs).not.toContain("outlook");
  });
});

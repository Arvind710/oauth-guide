import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { fileGuides, listGuides, loadGuide, loadGuideVersion } from "@/lib/guides";
import type { Guide } from "@/lib/schema/guide";
import { keys } from "@/lib/store/keys";
import { MemoryStore } from "@/lib/store/memory";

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
    expect(list.map((l) => `${l.slug}:${l.source}`)).toEqual(["asana:live", "github:live", "gmail:sample"]);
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
  const file = path.join(process.cwd(), "data", "library", "gmail.json");
  afterAll(() => rmSync(file, { force: true }));

  it("a reviewed library guide wins over live and sample", async () => {
    const s = new MemoryStore();
    const g = await sample("gmail");
    await persist(s, { ...g, version: V1 });
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify({ ...g, version: V2, origin: "library" }));
    expect(await loadGuide("gmail", s)).toMatchObject({ source: "library", guide: { version: V2 } });
    expect((await loadGuideVersion("gmail", V1, s))?.source).toBe("live");
  });
});

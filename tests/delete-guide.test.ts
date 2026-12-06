import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { deleteGuide, loadGuide, saveGuideVersion } from "@/lib/guides";
import { Guide } from "@/lib/schema/guide";
import { MemoryStore } from "@/lib/store/memory";
import { keys } from "@/lib/store/keys";

const sample = Guide.parse(JSON.parse(readFileSync("data/samples/github.json", "utf8")));
const as = (slug: string, version: string) => ({ ...structuredClone(sample), slug, version });

describe("deleteGuide", () => {
  it("removes every version, its index entry and its error-lookup entries", async () => {
    const s = new MemoryStore();
    await saveGuideVersion(s, as("microsoft_teams", "01M96FGBK207R21K1C3Z80Y6JQ"));
    await saveGuideVersion(s, as("microsoft_teams", "01M96FGBK207R21K1C3Z80Y6JR"));
    await saveGuideVersion(s, as("trello", "01M96FGBK207R21K1C3Z80Y6JS"));
    const before = (await s.smembers(keys.errorCorpus)).length;

    const dry = await deleteGuide(s, "microsoft_teams", { dryRun: true });
    expect(dry.removed.length).toBeGreaterThan(0);
    expect(await loadGuide("microsoft_teams", s)).not.toBeNull();

    await deleteGuide(s, "microsoft_teams");
    expect(await loadGuide("microsoft_teams", s)).toBeNull();
    expect(await s.smembers(keys.guideIndex)).toEqual(["trello"]);
    const corpus = await s.smembers(keys.errorCorpus);
    expect(corpus.every((c) => !c.includes('"microsoft_teams"'))).toBe(true);
    expect(corpus.length).toBeLessThan(before);
    expect(await loadGuide("trello", s)).not.toBeNull();
  });

  it("refuses a library guide", async () => {
    await expect(deleteGuide(new MemoryStore(), "gmail")).rejects.toThrow(/library guide/);
  });
});

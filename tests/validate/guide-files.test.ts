import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { validateGuideFiles } from "@/lib/validate/guide-files";
import { claim, p1Guide } from "../fixtures/guides";

let root: string;

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), "guides-"));
  await mkdir(path.join(root, "library"));
  await mkdir(path.join(root, "providers"));
});
afterEach(() => rm(root, { recursive: true, force: true }));

const write = (dir: string, name: string, value: unknown) =>
  writeFile(path.join(root, dir, name), typeof value === "string" ? value : JSON.stringify(value, null, 2));
const errorsOf = async () => (await validateGuideFiles(root)).flatMap((r) => r.errors);

describe("validateGuideFiles (EC-L01)", () => {
  it("passes a valid library guide", async () => {
    await write("library", "fixture-notes.json", p1Guide());
    expect(await errorsOf()).toEqual([]);
  });

  it("fails on invalid JSON, schema errors and invariant violations", async () => {
    await write("library", "broken.json", "{ not json");
    const bad = p1Guide();
    bad.sections.needOwnApp.claims = [claim("a", "Takes 3 days.")];
    await write("library", "fixture-notes.json", bad);
    const errors = await errorsOf();
    expect(errors.some((e) => e.startsWith("Invalid JSON"))).toBe(true);
    expect(errors.some((e) => e.startsWith("INV-3"))).toBe(true);
  });

  it("requires library origin, human review and a file name matching the slug", async () => {
    const g = p1Guide();
    g.origin = "live";
    delete g.meta.reviewedBy;
    await write("library", "wrong-name.json", g);
    const errors = await errorsOf();
    expect(errors).toContain('File name must be "fixture-notes.json".');
    expect(errors).toContain('Library guides must have origin "library".');
    expect(errors).toContain('Library guides must be human-reviewed (meta.reviewedBy = "human").');
  });

  it("validates provider paths and warns when a guide references an older one (EC-L03)", async () => {
    await write("providers", "example-notes.json", {
      provider: "example-notes",
      version: "2026-12-06",
      claims: [],
      sections: {},
    });
    await write("library", "fixture-notes.json", { ...p1Guide(), providerPathRef: "example-notes@2026-12-05" });
    const reports = await validateGuideFiles(root);
    expect(reports.flatMap((r) => r.errors)).toEqual([]);
    expect(reports.flatMap((r) => r.warnings)[0]).toMatch(/current provider path is example-notes@2026-12-06/);
  });

  it("reports schema errors in provider paths", async () => {
    await write("providers", "bad.json", { provider: "Bad Name", version: "today" });
    expect((await errorsOf()).length).toBeGreaterThan(0);
  });
});

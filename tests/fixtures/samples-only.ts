import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll } from "vitest";

/**
 * An old-format (v1) guide whose slug no timeline guide uses: a copy of the
 * GitHub sample as "acme-code". The library guides move to the timeline
 * format one by one (A36), so v1 rendering is tested on this fixture.
 */
export const V1_SLUG = "acme-code";

function dataFolder(withLibrary: boolean): string {
  const dir = mkdtempSync(path.join(tmpdir(), "oauth-guide-data-"));
  const data = path.join(process.cwd(), "data");
  if (withLibrary) symlinkSync(path.join(data, "library"), path.join(dir, "library"));
  const samples = path.join(dir, "samples");
  mkdirSync(samples);
  for (const f of readdirSync(path.join(data, "samples")))
    symlinkSync(path.join(data, "samples", f), path.join(samples, f));
  const v1 = JSON.parse(readFileSync(path.join(data, "samples", "github.json"), "utf8"));
  writeFileSync(path.join(samples, `${V1_SLUG}.json`), JSON.stringify({ ...v1, slug: V1_SLUG }));
  return dir;
}

function withDataFolder(withLibrary: boolean) {
  let dir = "";
  beforeAll(() => {
    dir = dataFolder(withLibrary);
    process.env.GUIDE_DATA_DIR = dir;
  });
  afterAll(() => {
    delete process.env.GUIDE_DATA_DIR;
    rmSync(dir, { recursive: true, force: true });
  });
}

/**
 * Point the guide loader at a data folder holding only data/samples (no
 * library) plus the v1 fixture, so tests of sample and live precedence don't
 * depend on which library guides are committed.
 */
export const withSamplesOnlyData = () => withDataFolder(false);

/** The real data folder plus the v1 fixture (as a sample). */
export const withV1Fixture = () => withDataFolder(true);

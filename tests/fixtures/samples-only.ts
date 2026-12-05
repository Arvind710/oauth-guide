import { mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll } from "vitest";

/**
 * Point the guide loader at a data folder holding only data/samples (no
 * library), so tests of sample and live precedence don't depend on which
 * library guides are committed.
 */
export function withSamplesOnlyData() {
  let dir = "";
  beforeAll(() => {
    dir = mkdtempSync(path.join(tmpdir(), "oauth-path-data-"));
    symlinkSync(path.join(process.cwd(), "data", "samples"), path.join(dir, "samples"));
    process.env.GUIDE_DATA_DIR = dir;
  });
  afterAll(() => {
    delete process.env.GUIDE_DATA_DIR;
    rmSync(dir, { recursive: true, force: true });
  });
}

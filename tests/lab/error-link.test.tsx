import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SiteHeader } from "@/components/site/site-header";

describe("header Error lookup link", () => {
  it("is still in the header for the rest of the site", () => {
    expect(renderToStaticMarkup(<SiteHeader />)).toMatch(/class="site-error-lookup[^"]*"[^>]*>Error lookup/);
  });
  it("is hidden on timeline-guide prototypes, where the copilot handles errors", () => {
    expect(readFileSync("app/globals.css", "utf8")).toMatch(
      /body:has\(\[data-lab-guide\]\) \.site-error-lookup \{\s*display: none;/,
    );
    expect(readFileSync("components/lab/lab-layout.tsx", "utf8")).toContain("data-lab-guide");
  });
});

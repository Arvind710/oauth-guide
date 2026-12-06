import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SiteHeader } from "@/components/site/site-header";

describe("site header", () => {
  it("has Guides and the agent menu; Error lookup lives on the home page and in guide copilots", () => {
    const html = renderToStaticMarkup(<SiteHeader />);
    expect(html).toContain(">Guides<");
    expect(html).toContain("Use with your agent");
    expect(html).not.toContain("Error lookup");
    expect(html).not.toContain("How it was built");
  });
  it("the home page keeps the error lookup at #errors", () => {
    expect(readFileSync("app/page.tsx", "utf8")).toMatch(/<Fold id="errors"/);
  });
});

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SiteHeader } from "@/components/site/site-header";

describe("site header", () => {
  it("has the agent menu and no Guides link (the logo goes home, where the guides are); errors are handled by each guide's copilot", () => {
    const html = renderToStaticMarkup(<SiteHeader />);
    expect(html).not.toContain(">Guides<");
    expect(html).toContain("Use with your agent");
    expect(html).not.toContain("Error lookup");
    expect(html.indexOf("How it was built")).toBeLessThan(html.indexOf("Use with your agent"));
  });
});

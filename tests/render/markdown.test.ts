import { describe, expect, it } from "vitest";
import { collectClaims } from "@/lib/rules/claims";
import { escapeMarkdown, renderMarkdown } from "@/lib/render/markdown";
import { renderAdminNote, renderBriefingNote } from "@/lib/render/notes";
import { claim, p1Guide, p3Guide } from "../fixtures/guides";

describe("renderMarkdown", () => {
  it.each([
    ["P1", p1Guide],
    ["P3", p3Guide],
  ] as const)("%s matches its snapshot", (_n, make) => {
    expect(renderMarkdown(make(), { baseUrl: "https://oauth-path-guides.vercel.app" })).toMatchSnapshot();
  });

  it("contains every claim's text, tag and source URL", () => {
    const g = p3Guide();
    const md = renderMarkdown(g);
    for (const { claim: c } of collectClaims(g)) {
      expect(md).toContain(escapeMarkdown(c.text));
      for (const s of c.sources) expect(md).toContain(s.url);
    }
  });

  it("marks unchecked, downgraded and corrected claims", () => {
    const g = p1Guide();
    g.sections.needOwnApp.claims = [
      claim("a", "Unchecked claim.", { check: { status: "unknown" } }),
      claim("b", "Downgraded claim.", {
        tag: "?",
        sources: [],
        check: { status: "downgraded", note: "no source found" },
      }),
      claim("c", "Corrected claim.", { check: { status: "corrected" } }),
    ];
    const md = renderMarkdown(g);
    expect(md).toMatch(/Unchecked claim\. `\[S\]` \[\d+\] _\(not checked\)_/);
    expect(md).toContain("Downgraded claim. `[?]` _(downgraded: no source found)_");
    expect(md).toContain("_(corrected)_");
  });

  it("shows the partial banner on incomplete guides (EC-K07)", () => {
    const g = p1Guide();
    g.meta.partial = true;
    expect(renderMarkdown(g)).toContain("> **Incomplete.**");
  });

  it("numbers each source URL once across the guide", () => {
    const md = renderMarkdown(p3Guide());
    const listed = md.split("## Sources")[1].match(/^\d+\. /gm) ?? [];
    const urls = new Set(collectClaims(p3Guide()).flatMap(({ claim: c }) => c.sources.map((s) => s.url)));
    expect(listed).toHaveLength(urls.size);
  });
});

describe("escapeMarkdown (EC-K02)", () => {
  it("neutralises HTML, links and formatting from untrusted text", () => {
    expect(escapeMarkdown("<script>alert(1)</script>")).toBe("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(escapeMarkdown("[click](javascript:alert(1))")).toBe("\\[click\\](javascript:alert(1))");
    expect(escapeMarkdown("*bold* _it_ `code` | # h")).toBe("\\*bold\\* \\_it\\_ \\`code\\` \\| \\# h");
    expect(escapeMarkdown("line one\nline two")).toBe("line one line two");
  });

  it("keeps an injected link in a claim from rendering as a link", () => {
    const g = p1Guide();
    g.sections.needOwnApp.claims = [
      claim("x", "See [docs](javascript:alert(1)) <img src=x>", { tag: "I", sources: [] }),
    ];
    const md = renderMarkdown(g);
    expect(md).not.toMatch(/[^\\]\]\(javascript:/); // an unescaped "](" would form a link
    expect(md).toContain("\\[docs\\](javascript:");
    expect(md).not.toContain("<img");
  });
});

describe("forwardable notes", () => {
  it("renders the admin note with when-it-applies and the link, without tags", () => {
    const note = renderAdminNote(p3Guide(), "https://oauth-path-guides.vercel.app/guides/fixture-mail");
    expect(note).toBe(
      "Please allow the app so our team can connect their mailboxes.\n\nWhen this applies:\n- Organisation admins can block apps that have not been verified.\n\nDetails: https://oauth-path-guides.vercel.app/guides/fixture-mail",
    );
  });

  it("renders the briefing note with what testers will see", () => {
    const note = renderBriefingNote(p3Guide());
    expect(note).toContain("You'll see a warning that the app isn't verified yet.");
    expect(note).toContain("- Test users' tokens expire after 7 days.");
    expect(note).not.toMatch(/\[S\]|\[T\]/);
  });

  it("returns an empty admin note when there is no admin gate", () => {
    expect(renderAdminNote(p1Guide())).toBe("");
  });
});

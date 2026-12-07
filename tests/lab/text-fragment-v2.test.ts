import { describe, expect, it } from "vitest";
import { quoteLink } from "@/lib/text-fragment";

const decoded = (u: string) => decodeURIComponent(u.split(":~:text=")[1] ?? "");

describe("quote links keep the page's own words", () => {
  it("underscores inside words stay (offline_access, client_id)", () => {
    const u = quoteLink(
      "https://learn.microsoft.com/x",
      "the client requests the `openid`, `offline_access`, and `https://graph.microsoft.com/mail.read` permissions",
    );
    expect(decoded(u)).toContain("offline_access");
    expect(decoded(u)).not.toContain("`");
  });

  it("Markdown emphasis is removed: **bold**, *italic*, _italic_", () => {
    const u = quoteLink(
      "https://x.example/a",
      "Browse to **Entra ID** > **App registrations** and select _New registration_.",
    );
    const d = decoded(u);
    expect(d).toContain("Browse to Entra ID > App");
    expect(d).not.toMatch(/[*]/);
    expect(d).not.toMatch(/(^|\s)_|_(\s|\.|$)/);
  });
});

import { describe, expect, it } from "vitest";
import { normaliseText, quotePresent } from "../../scripts/check-quotes";

describe("quote drift check", () => {
  it("matches quotes through markup, entities and bold", () => {
    const page = normaliseText(
      "<p>Browse to <b>Identity</b> &gt; <b>Applications</b> &gt; App registrations and select <b>New registration</b> .</p><p>If you haven&#x27;t created an app&#39;s token&hellip;</p>",
    );
    expect(
      quotePresent(
        "Browse to **Identity** > **Applications** > **App registrations** and select **New registration**.",
        page,
      ),
    ).toBe(true);
    expect(quotePresent("If you haven't created an app's token", page)).toBe(true);
    expect(
      quotePresent("The complete URL must be added as an allowed redirection URL in the Partner Dashboard.", page),
    ).toBe(false);
  });
});

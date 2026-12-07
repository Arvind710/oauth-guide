import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }) }));
const { RunRecovery } = await import("@/components/run/run-recovery");

describe("EC-B15 run recovery", () => {
  it("an app it couldn't place: says so, offers what it might be, and a box to try another name or docs URL", () => {
    const html = renderToStaticMarkup(
      <RunRecovery
        query="calendy"
        inputs={{}}
        stage="identify the app"
        message='Couldn&apos;t identify a developer platform for "calendy".'
        suggestions={[{ label: "Calendly API", query: "Calendly" }]}
        notFound
      />,
    );
    expect(html).toContain("We couldn&#x27;t tell which app you meant");
    expect(html).toContain("Did you mean");
    expect(html).toContain("Calendly API");
    expect(html).toContain("developer-docs URL");
    expect(html).toContain('value="calendy"');
    expect(html).toContain('href="/"');
  });

  it("any other stop: names the stage and offers Try again", () => {
    const html = renderToStaticMarkup(
      <RunRecovery
        query="Asana"
        inputs={{}}
        stage="reading the provider's docs"
        message="Search was unavailable."
        notFound={false}
      />,
    );
    expect(html).toContain("The run stopped while reading the provider");
    expect(html).toContain("Try again");
  });
});

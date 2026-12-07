import { describe, expect, it } from "vitest";
import { GET, POST } from "@/app/api/guides/[slug]/timing/route";
import { describeTiming, readTiming, timingFields } from "@/lib/lab/timing";
import { store } from "@/lib/store";
import { keys } from "@/lib/store/keys";

const ctx = (slug: string) => ({ params: Promise.resolve({ slug }) });
const post = (slug: string, body: unknown, ip = "203.0.113.21") =>
  POST(
    new Request(`http://x/api/guides/${slug}/timing`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip },
      body: JSON.stringify(body),
    }),
    ctx(slug),
  );

describe("timing reports: counts and sums only", () => {
  it("turns a report into hash fields and reads them back as an average", () => {
    const hash: Record<string, number> = {};
    for (const r of [
      { stepId: "secret", took: "about" as const, amount: 4 },
      { stepId: "secret", took: "more" as const, amount: 8 },
      { stepId: "secret", took: "about" as const },
    ])
      for (const [k, by] of timingFields(r)) hash[k] = (hash[k] ?? 0) + by;
    const t = readTiming(hash).secret;
    expect(t).toEqual({ less: 0, about: 2, more: 1, withAmount: 2, average: 6 });
    expect(describeTiming(t, "min")).toBe("3 developers who did this step: 2 about right, 1 more; 6 min on average.");
  });
});

describe("/api/guides/{slug}/timing", () => {
  it("counts a report for a step of the guide, and returns it", async () => {
    expect((await post("github", { stepId: "secret", took: "less", amount: 2 })).status).toBe(201);
    expect(await store().hgetall(keys.timing("github"))).toMatchObject({
      "secret:less": 1,
      "secret:n": 1,
      "secret:sum": 2,
    });
    const got = await (await GET(new Request("http://x"), ctx("github"))).json();
    expect(got.secret).toMatchObject({ less: 1, average: 2 });
  });

  it("rejects bad input, unknown guides and unknown steps", async () => {
    expect((await post("github", { stepId: "secret", took: "sometimes" })).status).toBe(400);
    expect((await post("github", { stepId: "secret", took: "less", amount: -1 })).status).toBe(400);
    expect((await post("nope", { stepId: "secret", took: "less" })).status).toBe(404);
    expect((await post("github", { stepId: "no-such-step", took: "less" })).status).toBe(404);
  });

  it("rate-limits one address", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 22; i++)
      statuses.push((await post("notion", { stepId: "secret", took: "about" }, "198.51.100.44")).status);
    expect(statuses).toContain(429);
  });
});

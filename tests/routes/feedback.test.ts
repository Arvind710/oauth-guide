import { describe, expect, it } from "vitest";
import { POST } from "@/app/api/feedback/route";
import { fileGuides } from "@/lib/guides";
import { store } from "@/lib/store";
import { keys } from "@/lib/store/keys";

const post = (body: unknown, ip = "203.0.113.9") =>
  POST(
    new Request("http://x/api/feedback", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip },
      body: JSON.stringify(body),
    }),
  );

describe("/api/feedback (A27)", async () => {
  const g = (await fileGuides()).find((f) => f.guide.slug === "github")!.guide;

  it("counts a yes for a stage of a guide version", async () => {
    const res = await post({ slug: g.slug, version: g.version, stage: "public", matched: true });
    expect(res.status).toBe(201);
    expect(await store().hgetall(keys.feedback(g.slug, g.version))).toMatchObject({ "public:yes": 1 });
  });

  it("rejects bad input and unknown guides", async () => {
    expect((await post({ slug: g.slug, version: g.version, stage: "launch", matched: true })).status).toBe(400);
    expect((await post({ slug: "nope", version: g.version, stage: "public", matched: false })).status).toBe(404);
  });

  it("rate-limits one address", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 22; i++)
      statuses.push(
        (await post({ slug: g.slug, version: g.version, stage: "testing", matched: false }, "198.51.100.7")).status,
      );
    expect(statuses).toContain(429);
  });
});

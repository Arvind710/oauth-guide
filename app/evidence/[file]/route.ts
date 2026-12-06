import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

/**
 * Hands-on screenshots for the "How this was built" page, served from
 * docs/evidence/screenshots (their single home in the repo). Prerendered at
 * build time; any other name is a 404.
 */
const DIR = path.join(process.cwd(), "docs", "evidence", "screenshots");

export function generateStaticParams() {
  return readdirSync(DIR)
    .filter((f) => /\.(png|gif)$/.test(f))
    .map((file) => ({ file }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  let body: Buffer;
  try {
    if (!/^[a-z0-9-]+\.(png|gif)$/.test(file) || !readdirSync(DIR).includes(file)) throw new Error("unknown");
    body = readFileSync(path.join(DIR, file));
  } catch {
    return new Response("Not found", { status: 404 }); // also when docs/ isn't deployed beside a request-time render
  }
  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": file.endsWith(".gif") ? "image/gif" : "image/png",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}

import github from "@/data/lab/github.json";
import gmail from "@/data/lab/gmail.json";
import notion from "@/data/lab/notion.json";
import shopify from "@/data/lab/shopify.json";
import { LabGuide, labGuideProblems } from "@/lib/schema/guide-v2";

/** Library guides in the timeline format. Parsed and cross-checked once; a bad file fails the build, not a request. */
function parse(raw: unknown): LabGuide {
  const g = LabGuide.parse(raw);
  const problems = labGuideProblems(g);
  if (problems.length) throw new Error(`data/lab/${g.slug}.json: ${problems.join("; ")}`);
  return g;
}

const GUIDES: Record<string, LabGuide> = Object.fromEntries(
  [github, gmail, notion, shopify].map((raw) => parse(raw)).map((g) => [g.slug, g]),
);

export const labSlugs = () => Object.keys(GUIDES);
export const loadLabGuide = (slug: string): LabGuide | undefined => GUIDES[slug];

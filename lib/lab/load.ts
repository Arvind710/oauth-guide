import gmail from "@/data/lab/gmail.json";
import { LabGuide } from "@/lib/schema/guide-v2";

/** Timeline guides (prototype). Parsed once; an invalid file fails the build, not a request. */
const GUIDES: Record<string, LabGuide> = { gmail: LabGuide.parse(gmail) };

export const labSlugs = () => Object.keys(GUIDES);
export const loadLabGuide = (slug: string): LabGuide | undefined => GUIDES[slug];

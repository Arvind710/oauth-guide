import { readdir, readFile } from "node:fs/promises";
import { isWithdrawnVersion } from "@/lib/withdrawn";
import path from "node:path";
import { errorIndexEntries } from "@/lib/agent/derive";
import { brandDomain } from "@/lib/logo";
import { mergeDuplicateSteps, ownerRules, toTimeline } from "@/lib/agent/to-timeline";
import { labSlugs, loadLabGuide } from "@/lib/lab/load";
import { LabGuide, labGuideProblems } from "@/lib/schema/guide-v2";
import { defaultAnswers, type KeyFigure, keyFigures, summarize } from "@/lib/lab/path";
import { Guide } from "@/lib/schema/guide";
import { store as defaultStore, type Store } from "@/lib/store";
import { keys } from "@/lib/store/keys";

/**
 * Where guides come from, in precedence order (architecture §8):
 *   1. library: human-reviewed JSON in data/library (A6)
 *   2. live: the latest generated guide in the store
 *   3. sample: unreviewed pipeline output in data/samples, so the site works
 *      with no secrets (A35). Samples are replaced by library guides in M5.
 */
export type GuideSource = "library" | "live" | "sample";

export interface LoadedGuide {
  guide: Guide;
  source: GuideSource;
}

export interface GuideSummary {
  slug: string;
  product: string;
  provider: string;
  /** The app's developer-docs host, for its logo. */
  domain: string;
  pattern: Guide["pattern"];
  version: string;
  generatedAt: string;
  source: GuideSource;
}

/** Data folder; tests point GUIDE_DATA_DIR at a fixture folder. */
const dataDir = () => process.env.GUIDE_DATA_DIR ?? path.join(process.cwd(), "data");
const SLUG = /^[a-z0-9][a-z0-9_-]*(~[0-9a-f]{8,12})?$/;
const VERSION = /^[0-9A-HJKMNP-TV-Z]{26}$/;

export const isSlug = (s: string) => SLUG.test(s) && s.length <= 80;
export const isVersion = (v: string) => VERSION.test(v);

async function readFileGuide(dir: "library" | "samples", slug: string): Promise<Guide | null> {
  if (!isSlug(slug)) return null;
  const raw = await readFile(path.join(dataDir(), dir, `${slug}.json`), "utf8").catch(() => null);
  if (raw === null) return null;
  const parsed = Guide.safeParse(JSON.parse(raw));
  return parsed.success ? parsed.data : null;
}

async function listFileGuides(dir: "library" | "samples"): Promise<Guide[]> {
  const names = await readdir(path.join(dataDir(), dir)).catch(() => [] as string[]);
  const guides = await Promise.all(
    names.filter((n) => n.endsWith(".json")).map((n) => readFileGuide(dir, n.replace(/\.json$/, ""))),
  );
  return guides.filter((g): g is Guide => g !== null);
}

async function fromStore(s: Store, slug: string, version?: string): Promise<Guide | null> {
  try {
    const v = version ?? (await s.get<string>(keys.guideLatest(slug)));
    if (!v) return null;
    const parsed = Guide.safeParse(await s.get(keys.guideVersion(slug, v)));
    return parsed.success ? parsed.data : null;
  } catch {
    return null; // storage down: fall through to files (EC-H01)
  }
}

/** The current guide for a slug, by precedence. */
export async function loadGuide(slug: string, s: Store = defaultStore()): Promise<LoadedGuide | null> {
  if (!isSlug(slug)) return null;
  const library = await readFileGuide("library", slug);
  if (library) {
    // A follow-up research version of the library guide supersedes it (A32).
    const extended = await fromStore(s, slug);
    if (extended?.meta.followUpOf === library.version) return { guide: extended, source: "library" };
    return { guide: library, source: "library" };
  }
  const live = await fromStore(s, slug);
  if (live && !isWithdrawnVersion(slug, live.meta.generatedAt)) return { guide: live, source: "live" };
  if (live) return null;
  const sample = await readFileGuide("samples", slug);
  return sample ? { guide: sample, source: "sample" } : null;
}

/** A specific version (permalink). Versions never change once written (A5). */
export async function loadGuideVersion(
  slug: string,
  version: string,
  s: Store = defaultStore(),
): Promise<LoadedGuide | null> {
  if (!isSlug(slug) || !isVersion(version)) return null;
  for (const dir of ["library", "samples"] as const) {
    const g = await readFileGuide(dir, slug);
    if (g?.version === version) return { guide: g, source: dir === "library" ? "library" : "sample" };
  }
  const live = await fromStore(s, slug, version);
  return live && !isWithdrawnVersion(slug, live.meta.generatedAt) ? { guide: live, source: "live" } : null;
}

/** Every URL the guide cites, to tell the app's own domain from a docs host such as github.com. */
const citedUrls = (g: Guide) => JSON.stringify(g).match(/https?:\/\/[^\s"')\]]+/g) ?? [];
export const brandOf = (g: Guide, host = g.resolved.devDomain) => brandDomain(g.resolved.product, host, citedUrls(g));

const summary = (g: Guide, source: GuideSource): GuideSummary => ({
  slug: g.slug,
  product: g.resolved.product,
  provider: g.resolved.provider,
  domain: brandOf(g) ?? "",
  pattern: g.pattern,
  version: g.version,
  generatedAt: g.meta.generatedAt,
  source,
});

/** Every guide the site can serve, one per slug, by precedence. Tailored variants (slug~hash) are excluded. */
export async function listGuides(s: Store = defaultStore()): Promise<GuideSummary[]> {
  const bySlug = new Map<string, GuideSummary>();
  const retired = new Set<string>();
  for (const g of await listFileGuides("library")) {
    // A timeline guide is what /guides/<slug> shows: list its review date. Library guides
    // still in the earlier format (Outlook) aren't listed; their pages stay reachable.
    const timeline = loadLabGuide(g.slug);
    if (!timeline) {
      retired.add(g.slug);
      continue;
    }
    bySlug.set(g.slug, { ...summary(g, "library"), generatedAt: `${timeline.lastReviewed}T00:00:00.000Z` });
  }
  let liveSlugs: string[] = [];
  try {
    liveSlugs = await s.smembers(keys.guideIndex);
  } catch {
    liveSlugs = [];
  }
  for (const slug of liveSlugs) {
    if (bySlug.has(slug) || retired.has(slug) || slug.includes("~")) continue;
    const g = await fromStore(s, slug);
    if (g) bySlug.set(slug, summary(g, "live"));
  }
  for (const g of await listFileGuides("samples"))
    if (!bySlug.has(g.slug) && !retired.has(g.slug)) bySlug.set(g.slug, summary(g, "sample"));
  return [...bySlug.values()].sort((a, b) => a.product.localeCompare(b.product));
}

/**
 * The logo's domain: timelines stored before A44 have none, and a docs host such as github.com is not
 * the app's brand (Airtable), so it is worked out again on read.
 */
const withDomain = (t: LabGuide, g: Guide): LabGuide => {
  const domain = brandOf(g, t.domain ?? g.resolved.devDomain);
  if (domain === t.domain) return t;
  const out = { ...t };
  if (domain) out.domain = domain;
  else delete out.domain;
  return out;
};

/**
 * A generated guide in the timeline format (A37): the one stored with it, else
 * converted on read from the checked v1 sections (guides made before A37).
 */
export function timelineOf(g: Guide): LabGuide | undefined {
  const stored = LabGuide.safeParse(g.timeline);
  if (stored.success && labGuideProblems(stored.data).length === 0)
    return withDomain(mergeDuplicateSteps(ownerRules(markBlockers(stored.data))), g);
  const converted = toTimeline(g);
  return converted ? withDomain(mergeDuplicateSteps(converted), g) : undefined;
}

/**
 * Generated guides stored before their problems were sorted into blockers and
 * pitfalls had every one unmarked, though all came from the blockers section:
 * they read as blockers.
 */
function markBlockers(t: LabGuide): LabGuide {
  if (t.testedHandsOn || t.problemsSorted) return t;
  return {
    ...t,
    phases: t.phases.map((p) => ({
      ...p,
      steps: p.steps.map((s) => ({ ...s, pitfalls: s.pitfalls.map((x) => ({ ...x, blocker: true })) })),
    })),
  };
}

/**
 * The timeline guide served at /guides/<slug>: the bundled library file, else a
 * generated guide's timeline. Library guides without a timeline file (Outlook)
 * stay in the earlier format.
 */
export async function loadTimeline(slug: string, s: Store = defaultStore()): Promise<LabGuide | undefined> {
  const bundled = loadLabGuide(slug);
  if (bundled) return bundled;
  const loaded = await loadGuide(slug, s);
  return loaded && loaded.source !== "library" ? timelineOf(loaded.guide) : undefined;
}

/** A tested library guide as the home page shows it: what it gets you and two figures for the default answers. */
export interface TestedCard {
  slug: string;
  product: string;
  provider: string;
  domain?: string;
  headline: string;
  lastReviewed: string;
  testedHandsOn: boolean;
  /** Minutes to a first working connection for the default answers (lo, hi). */
  firstMin: [number, number];
  figures: KeyFigure[];
}

/** The library's timeline guides (each tested by hand), by product. No store read, so the page can render them at once. */
export function testedCards(): TestedCard[] {
  return labSlugs()
    .map((slug) => loadLabGuide(slug)!)
    .map((lab) => {
      const answers = defaultAnswers(lab);
      return {
        slug: lab.slug,
        product: lab.product,
        provider: lab.provider,
        domain: lab.domain,
        headline: lab.headline ?? lab.product,
        lastReviewed: lab.lastReviewed,
        testedHandsOn: lab.testedHandsOn,
        firstMin: summarize(lab, answers).firstConnection.activeMin,
        figures: keyFigures(lab, answers),
      };
    })
    .sort((a, b) => a.product.localeCompare(b.product));
}

/** Guides the research agent made (live runs and samples), kept apart from the tested library; newest first. */
export async function generatedGuides(s: Store = defaultStore()): Promise<GuideSummary[]> {
  const tested = new Set(labSlugs());
  return (await listGuides(s))
    .filter((g) => !tested.has(g.slug) && g.source !== "library" && !isWithdrawnVersion(g.slug, g.generatedAt))
    .sort((a, b) => b.generatedAt.localeCompare(a.generatedAt));
}

/** Guides from files only (library + samples): used where the store must not be read. */
export async function fileGuides(): Promise<LoadedGuide[]> {
  const library = (await listFileGuides("library")).map((guide) => ({ guide, source: "library" as const }));
  const samples = (await listFileGuides("samples"))
    .filter((g) => !library.some((l) => l.guide.slug === g.slug))
    .map((guide) => ({ guide, source: "sample" as const }));
  return [...library, ...samples];
}

/**
 * Write a guide version and make it the slug's latest (architecture §8).
 * Versions are immutable; the error index gains the version's error strings.
 */
export async function saveGuideVersion(s: Store, g: Guide): Promise<void> {
  await s.set(keys.guideVersion(g.slug, g.version), g);
  await s.set(keys.guideLatest(g.slug), g.version);
  await s.append(keys.guideVersions(g.slug), { version: g.version, at: g.meta.generatedAt });
  await s.sadd(keys.guideIndex, g.slug);
  for (const e of errorIndexEntries(g)) {
    await s.sadd(keys.errorIndex(e.key), JSON.stringify(e.ref));
    await s.sadd(keys.errorCorpus, JSON.stringify({ error: e.error, ...e.ref }));
  }
}

/**
 * Remove a generated guide and everything saved with it: every version, its
 * place in the guide list, its error-lookup entries, feedback counts and source
 * checks. Variants made for other answers (`slug~hash`) go too. Library guides
 * (files) are refused. Returns the keys removed; with `dryRun`, removes nothing.
 */
export async function deleteGuide(
  s: Store,
  slug: string,
  { dryRun = false }: { dryRun?: boolean } = {},
): Promise<{ slugs: string[]; removed: string[] }> {
  const base = slug.split("~")[0];
  if (loadLabGuide(base) || (await fileGuides()).some((f) => f.source === "library" && f.guide.slug === base))
    throw new Error(`${base} is a library guide; edit its file instead.`);
  const slugs = (await s.smembers(keys.guideIndex)).filter((x) => x === base || x.startsWith(`${base}~`));
  if (!slugs.includes(base) && (await s.get(keys.guideLatest(base)))) slugs.push(base);
  const removed: string[] = [];
  const del = async (key: string) => {
    removed.push(key);
    if (!dryRun) await s.del(key);
  };
  const srem = async (key: string, member: string) => {
    removed.push(`${key} − ${member.slice(0, 80)}`);
    if (!dryRun) await s.srem(key, member);
  };
  for (const sl of slugs) {
    const versions = (await s.range<{ version: string }>(keys.guideVersions(sl))).map((v) => v.version);
    const latest = await s.get<string>(keys.guideLatest(sl));
    for (const v of new Set([...versions, ...(latest ? [latest] : [])])) {
      const g = Guide.safeParse(await s.get(keys.guideVersion(sl, v)));
      if (g.success)
        for (const e of errorIndexEntries(g.data)) {
          await srem(keys.errorIndex(e.key), JSON.stringify(e.ref));
          await srem(keys.errorCorpus, JSON.stringify({ error: e.error, ...e.ref }));
        }
      await del(keys.guideVersion(sl, v));
      await del(keys.feedback(sl, v));
    }
    for (const k of [keys.guideLatest(sl), keys.guideVersions(sl), keys.quoteHealth(sl), keys.quoteHealthLock(sl)])
      await del(k);
    await srem(keys.guideIndex, sl);
  }
  return { slugs, removed };
}

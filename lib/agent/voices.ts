import { getFollowing, safeGet, type ProbeFetch } from "./probes";

/**
 * Other developers' voices (plan 1d): before the gaps pass, ask free search
 * APIs for threads about this product's OAuth setup, review and errors:
 * Stack Overflow (Stack Exchange API), GitHub issues, and the provider's own
 * Discourse forum when it has one. The gaps pass gets them ranked by
 * relevance, recency and votes, and reads the best instead of searching
 * blind. Plain HTTP through the probe guards; failures return nothing.
 */

export interface Voice {
  source: "Stack Overflow" | "GitHub issue" | "Forum";
  title: string;
  url: string;
  /** YYYY-MM of the last activity. */
  date: string;
  /** Votes or reactions; replies for forum topics. */
  score: number;
  answered: boolean;
}

const TOPIC =
  /oauth|authori[sz]|consent|scope|redirect|token|verif|review|approv|app (registration|review)|client[_ ]?(id|secret)|invalid_grant|access_denied|unauthori[sz]ed|403|401/i;

const month = (d: Date) => d.toISOString().slice(0, 7);
const decode = (s: string) =>
  s
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");

async function json<T>(url: string, get: ProbeFetch): Promise<T | null> {
  const res = await getFollowing(url, get).catch(() => null);
  if (!res || res.status !== 200) return null;
  try {
    return JSON.parse(res.body) as T;
  } catch {
    return null;
  }
}

export async function stackOverflow(product: string, get: ProbeFetch = safeGet): Promise<Voice[]> {
  const q = encodeURIComponent(`${product} oauth`);
  const r = await json<{
    items?: {
      title: string;
      link: string;
      score: number;
      is_answered: boolean;
      last_activity_date: number;
    }[];
  }>(
    `https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=relevance&q=${q}&site=stackoverflow&pagesize=20`,
    get,
  );
  return (r?.items ?? []).map((i) => ({
    source: "Stack Overflow" as const,
    title: decode(i.title),
    url: i.link,
    date: month(new Date(i.last_activity_date * 1000)),
    score: i.score,
    answered: i.is_answered,
  }));
}

export async function githubIssues(product: string, get: ProbeFetch = safeGet): Promise<Voice[]> {
  const q = encodeURIComponent(`"${product}" oauth in:title is:issue`);
  const r = await json<{
    items?: {
      title: string;
      html_url: string;
      updated_at: string;
      state: string;
      reactions?: { total_count: number };
      comments: number;
    }[];
  }>(`https://api.github.com/search/issues?q=${q}&sort=reactions&order=desc&per_page=20`, get);
  return (r?.items ?? []).map((i) => ({
    source: "GitHub issue" as const,
    title: i.title,
    url: i.html_url,
    date: i.updated_at.slice(0, 7),
    score: (i.reactions?.total_count ?? 0) + i.comments,
    answered: i.state === "closed",
  }));
}

/** The provider's Discourse forum, if one answers at a usual address. */
export async function discourse(domain: string, product: string, get: ProbeFetch = safeGet): Promise<Voice[]> {
  const hosts = ["community", "forum", "forums", "discuss", "devcommunity"].map((s) => `${s}.${domain}`);
  const q = encodeURIComponent(`oauth ${product}`);
  const all = await Promise.all(
    hosts.map(async (h) => {
      const r = await json<{
        topics?: {
          id: number;
          slug: string;
          title: string;
          last_posted_at?: string;
          posts_count: number;
          has_accepted_answer?: boolean;
        }[];
      }>(`https://${h}/search.json?q=${q}`, get);
      return (r?.topics ?? []).map((t) => ({
        source: "Forum" as const,
        title: t.title,
        url: `https://${h}/t/${t.slug}/${t.id}`,
        date: (t.last_posted_at ?? "").slice(0, 7),
        score: t.posts_count,
        answered: !!t.has_accepted_answer,
      }));
    }),
  );
  return all.flat();
}

/** Relevant to OAuth setup, from the last three years, best first: recent, answered and voted. */
/**
 * Relevant to setting up one's own OAuth app, from the last five years, best first: recent, answered,
 * voted. Threads about connecting an AI tool through an MCP server are a different journey, and
 * GitHub issues are mostly other projects' bugs, so they count less and at most four are kept.
 */
export function rankVoices(vs: Voice[], now = new Date(), max = 12, product = ""): Voice[] {
  const cutoff = month(new Date(now.getTime() - 5 * 365 * 86_400_000));
  const seenUrl = new Set<string>();
  const seenTitle = new Set<string>();
  const key = (t: string) =>
    t
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  const named = (t: string) => !product || t.toLowerCase().includes(product.toLowerCase().split(" ")[0]);
  let github = 0;
  return vs
    .filter((v) => TOPIC.test(v.title) && !/\bMCP\b/i.test(v.title) && (!v.date || v.date >= cutoff))
    .filter((v) => v.source !== "GitHub issue" || named(v.title))
    .filter((v) =>
      seenUrl.has(v.url) || seenTitle.has(key(v.title))
        ? false
        : (seenUrl.add(v.url), seenTitle.add(key(v.title)), true),
    )
    .map((v) => {
      const ageYears = v.date ? (now.getTime() - new Date(`${v.date}-01`).getTime()) / (365 * 86_400_000) : 3;
      const rank =
        Math.log2(2 + Math.max(0, v.score)) +
        (v.answered ? 1 : 0) -
        ageYears / 2 -
        (v.source === "GitHub issue" ? 1.5 : 0);
      return { v, rank };
    })
    .sort((a, b) => b.rank - a.rank)
    .filter((x) => (x.v.source === "GitHub issue" ? ++github <= 4 : true))
    .slice(0, max)
    .map((x) => x.v);
}

export async function voices(
  r: { product: string; officialDomains: string[] },
  opts: { get?: ProbeFetch; now?: Date; deadlineMs?: number } = {},
): Promise<Voice[]> {
  const get = opts.get ?? safeGet;
  const domain = (r.officialDomains[0] ?? "")
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .split(".")
    .slice(-2)
    .join(".");
  const work = Promise.all([
    stackOverflow(r.product, get).catch(() => []),
    githubIssues(r.product, get).catch(() => []),
    domain ? discourse(domain, r.product, get).catch(() => []) : Promise.resolve([]),
  ]).then((xs) => rankVoices(xs.flat(), opts.now, 12, r.product));
  const timeout = new Promise<Voice[]>((resolve) => setTimeout(() => resolve([]), opts.deadlineMs ?? 6_000));
  return Promise.race([work, timeout]);
}

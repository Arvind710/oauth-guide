import { getFollowing, safeGet, type ProbeFetch } from "./probes";

/**
 * The docs map (plan 1c): before research, read the provider's own index of
 * its docs (llms.txt, else sitemap.xml) and rank its pages for what an OAuth
 * guide needs. The best few are handed to the official research pass as
 * starting pages, so its few searches and fetches land on the right pages.
 * Plain HTTP through the probe guards (no model, no cost); any failure just
 * means research starts from the docs URL alone, as before.
 */

export interface DocPage {
  url: string;
  title: string;
  score: number;
}

const WEIGHTS: [RegExp, number][] = [
  [/oauth/i, 4],
  [/authori[sz]/i, 3],
  [/regist(er|ration)|create[-_ ]?(an?[-_ ])?app|app[-_ ]?setup|getting[-_ ]started/i, 3],
  [/scopes?|permissions?/i, 2],
  [/verif(y|ication)|review|publish|marketplace|listing|distribut/i, 2],
  [/consent/i, 2],
  [/token|refresh/i, 1],
  [/errors?|troubleshoot/i, 1],
  [/quickstart|auth(entication)?\b/i, 1],
];
const PENALTY =
  /changelog|release[-_ ]notes|blog|\/legal|terms|pricing|careers|\/(es|fr|de|ja|ko|zh|pt|it)(-[a-z]{2})?\//i;

export function scorePage(url: string, title = ""): number {
  const text = `${decodeURIComponent(url)} ${title}`;
  let s = 0;
  for (const [re, w] of WEIGHTS) if (re.test(text)) s += w;
  if (PENALTY.test(url)) s -= 5;
  return s;
}

/** Links in an llms.txt: "- [Title](https://…): note". */
export function parseLlmsTxt(body: string): { url: string; title: string }[] {
  return [...body.matchAll(/\[([^\]]{1,200})\]\((https:\/\/[^)\s]+)\)/g)].map((m) => ({ title: m[1], url: m[2] }));
}

/** <loc> entries of a sitemap or sitemap index. */
export function parseSitemap(body: string): string[] {
  return [...body.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, "&"));
}

const onDomains = (url: string, domains: string[]) => {
  try {
    const h = new URL(url).hostname.toLowerCase();
    return domains.some((d) => h === d || h.endsWith(`.${d}`));
  } catch {
    return false;
  }
};

const titleFromUrl = (url: string) =>
  decodeURIComponent(new URL(url).pathname.split("/").filter(Boolean).at(-1) ?? url).replace(/[-_]+/g, " ");

export async function docsMap(
  r: { devDocsUrl: string; officialDomains: string[]; product?: string },
  opts: { get?: ProbeFetch; max?: number; deadlineMs?: number } = {},
): Promise<DocPage[]> {
  const get = opts.get ?? safeGet;
  const domains = r.officialDomains.map((d) =>
    d
      .replace(/^https?:\/\//, "")
      .replace(/\/.*$/, "")
      .toLowerCase(),
  );
  let docsHost: string;
  try {
    docsHost = new URL(r.devDocsUrl).hostname;
  } catch {
    return [];
  }
  const fetchText = async (url: string) => {
    const res = await getFollowing(url, get).catch(() => null);
    return res && res.status === 200 ? res.body : "";
  };
  const work = (async () => {
    const found = new Map<string, { url: string; title: string }>();
    const add = (url: string, title?: string) => {
      const clean = url.split("#")[0];
      if (onDomains(clean, domains.length ? domains : [docsHost]) && !found.has(clean))
        found.set(clean, { url: clean, title: title ?? titleFromUrl(clean) });
    };
    const llms = await fetchText(`https://${docsHost}/llms.txt`);
    // llms.txt often links the Markdown copy of a page; cite the page itself.
    for (const l of parseLlmsTxt(llms)) add(l.url.replace(/\.md$/, ""), l.title);
    // Microsoft Learn has no usable index at its root, but a public search API.
    if (found.size === 0 && docsHost === "learn.microsoft.com")
      for (const q of [`${r.product ?? ""} OAuth app registration`, `${r.product ?? ""} permissions consent`]) {
        const body = await fetchText(
          `https://learn.microsoft.com/api/search?search=${encodeURIComponent(q.trim())}&locale=en-us&%24top=10`,
        );
        try {
          for (const x of (JSON.parse(body) as { results?: { title: string; url: string }[] }).results ?? [])
            add(x.url, x.title);
        } catch {
          // not JSON: no results
        }
      }
    if (found.size === 0) {
      const map = await fetchText(`https://${docsHost}/sitemap.xml`);
      const locs = parseSitemap(map);
      // A sitemap index: read up to two child sitemaps that look like docs.
      const children = locs.filter((u) => /\.xml(\?|$)/.test(u));
      for (const u of children.filter((c) => /doc|guide|dev|api/i.test(c)).slice(0, 2))
        for (const loc of parseSitemap(await fetchText(u))) add(loc);
      for (const loc of locs.filter((u) => !/\.xml(\?|$)/.test(u))) add(loc);
    }
    return [...found.values()]
      .map((p) => ({ ...p, score: scorePage(p.url, p.title) }))
      .filter((p) => p.score >= 3)
      .sort((a, b) => b.score - a.score || a.url.length - b.url.length)
      .slice(0, opts.max ?? 10);
  })();
  const timeout = new Promise<DocPage[]>((resolve) => setTimeout(() => resolve([]), opts.deadlineMs ?? 6_000));
  return Promise.race([work.catch(() => []), timeout]);
}

import type { MetadataRoute } from "next";
import { sitemapRepos, type SitemapRepo } from "@/lib/db";
import { FACETS_VERSION } from "@/lib/facets";
import { OS_SLUG, type OS } from "@/lib/os";
import { sortedPicks } from "@/lib/picks";
import { isPublished, loadLists } from "./lists/data";

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

// Rebuilt at most once an hour, so new repos on the shelf get discovered.
export const revalidate = 3600;

// What goes in for search engines (2026-12-17, Search Console: 481 of ~16,000 URLs indexed, 8,745 "discovered, not
// indexed", most of them per-system pages ~88% the same as their manual). A sitemap tells Google what we think is
// worth its time, so it lists the manuals people want and only the system pages that add something:
// - a manual, when people look for it: enough stars, visits, "got it running" votes, or trending now;
// - its Windows and Linux pages, only when they differ from the manual (facets " page:windows ", lib/facets.ts);
//   /macos never: the manual opens on macOS, so it's the same page (its canonical points at the manual);
// - never bait-looking repos (" bait "), which are also noindex on the page.
// Manuals left out are still pages, linked from the shelf and lists, and come in once people visit them.
const MIN_STARS = 100;
const MIN_VIEWS = 3;
const wanted = (r: SitemapRepo) => r.stars >= MIN_STARS || r.views >= MIN_VIEWS || r.votes > 0 || r.rising;
const PAGE_OS: OS[] = ["windows", "linux"];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Facts for older rows are filled in by the lists and shelf (ensureFacets), not here: reading a hundred whole
  // manuals first made the sitemap slow enough to come out with no repos at all (2026-12-27: 61 URLs live, none of
  // them manuals, since the Dec 24 deploy).
  const all = await sitemapRepos(12000);
  // No repos means the database didn't answer, not an empty shelf. Failing here keeps the last good sitemap (it's
  // made again on the next request after the hour) instead of telling Google the manuals are gone. At build time
  // there's no last copy to keep, so the build goes on and the hourly remake fills it in.
  if (!all.length && process.env.NEXT_PHASE !== "phase-production-build") throw new Error("sitemap: no repos from the database, keeping the last sitemap");
  const repos = all.filter((r) => !r.facets.includes(" bait ") && wanted(r));
  // A row not filled in yet keeps its Windows and Linux pages, as before, until its facts are there.
  const current = (r: SitemapRepo) => r.facets.startsWith(` ${FACETS_VERSION} `);
  const lists = (await loadLists()).filter(isPublished);
  return [
    { url: SITE, changeFrequency: "daily", priority: 1 },
    { url: `${SITE}/shelf`, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE}/how-it-works`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE}/private`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE}/developers`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE}/newsletter`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE}/advertise`, changeFrequency: "monthly", priority: 0.4 },
    ...(lists.length ? [{ url: `${SITE}/lists`, changeFrequency: "daily" as const, priority: 0.8 }] : []),
    ...lists.map((l) => ({ url: `${SITE}/lists/${l.slug}`, changeFrequency: "daily" as const, priority: 0.8 })),
    ...["about", "privacy", "terms", "contact"].map((p) => ({ url: `${SITE}/${p}`, changeFrequency: "yearly" as const, priority: 0.3 })),
    ...((await sortedPicks()).length ? [{ url: `${SITE}/finds`, changeFrequency: "weekly" as const, priority: 0.8 }] : []),
    ...repos.flatMap((r) => [
      { url: `${SITE}/${r.fullName}`, lastModified: new Date(r.analyzedAt), changeFrequency: "weekly" as const, priority: 0.7 },
      ...PAGE_OS.filter((os) => !current(r) || r.facets.includes(` page:${os} `)).map((os) => ({
        url: `${SITE}/${r.fullName}/${OS_SLUG[os]}`,
        lastModified: new Date(r.analyzedAt),
        changeFrequency: "weekly" as const,
        priority: 0.6,
      })),
    ]),
  ];
}

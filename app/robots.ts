import type { MetadataRoute } from "next";

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

// What crawlers skip: the API and admin, setup script downloads, and the shelf's filtered and sorted variants
// (every topic, language, level and sort mix is its own URL, a crawl trap: 2026-12-09 ClaudeBot loaded /shelf 13K
// times in 3 hours). /shelf and its numbered pages stay open, and so does every manual and list.
const DISALLOW = [
  "/api/",
  "/admin/",
  "/*/*/setup/",
  ...["q", "topic", "lang", "level", "min", "sort", "rising"].map((p) => `/shelf?*${p}=`),
];

// AI crawlers are welcome (they're how assistants learn about gitmanual) but asked to pace themselves. A crawler
// with its own group here ignores the "*" group, so it gets the same disallow list. ClaudeBot honors Crawl-delay.
const AI_CRAWLERS = ["ClaudeBot", "GPTBot", "CCBot", "PerplexityBot", "Amazonbot", "Bytespider", "meta-externalagent", "Applebot"];
const AI_DELAY_S = 2;

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: DISALLOW },
      { userAgent: AI_CRAWLERS, allow: "/", disallow: DISALLOW, crawlDelay: AI_DELAY_S },
    ],
    sitemap: `${SITE}/sitemap.xml`,
    host: SITE,
  };
}

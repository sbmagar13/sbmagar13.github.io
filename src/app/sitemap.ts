import type { MetadataRoute } from "next";
import { getAllBlogPosts, getAllTags } from "@/lib/blog";
import { GAMES } from "@/app/play/games";
import { LEARN } from "@/app/learn/pages";
import { TOOLS } from "@/app/tools/tools";
import reports from "@/data/reports.json";

export const dynamic = "force-static";

const SITE_URL = "https://sagarbudhathoki.com";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date("2026-06-11");
  const playDate = new Date("2026-12-28");
  const learnDate = new Date("2026-12-29");
  const toolsDate = new Date("2026-12-30");
  const statusDate = new Date("2026-12-31");

  const blogEntries: MetadataRoute.Sitemap = getAllBlogPosts().map((post) => ({
    url: `${SITE_URL}/blog/${post.slug}/`,
    lastModified: new Date(post.date),
    changeFrequency: "yearly",
    priority: 0.7,
  }));

  const tagEntries: MetadataRoute.Sitemap = getAllTags().map(({ tag }) => ({
    url: `${SITE_URL}/blog/tags/${tag}/`,
    lastModified,
    changeFrequency: "monthly",
    priority: 0.4,
  }));

  const latestPostDate = blogEntries.length
    ? blogEntries
        .map((entry) => entry.lastModified as Date)
        .sort((a, b) => b.getTime() - a.getTime())[0]
    : lastModified;

  return [
    { url: `${SITE_URL}/`, lastModified, changeFrequency: "monthly", priority: 1 },
    { url: `${SITE_URL}/work/`, lastModified, changeFrequency: "monthly", priority: 0.9 },
    { url: `${SITE_URL}/blog/`, lastModified: latestPostDate, changeFrequency: "weekly", priority: 0.8 },
    { url: `${SITE_URL}/vim/`, lastModified, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/play/`, lastModified: playDate, changeFrequency: "monthly", priority: 0.8 },
    ...GAMES.map((g) => ({
      url: `${SITE_URL}/play/${g.slug}/`,
      lastModified: playDate,
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
    { url: `${SITE_URL}/tools/`, lastModified: playDate, changeFrequency: "monthly", priority: 0.7 },
    ...TOOLS.map((t) => ({
      url: `${SITE_URL}/tools/${t.id}/`,
      lastModified: toolsDate,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
    { url: `${SITE_URL}/learn/`, lastModified: learnDate, changeFrequency: "monthly", priority: 0.8 },
    ...LEARN.map((p) => ({
      url: `${SITE_URL}/learn/${p.slug}/`,
      lastModified: learnDate,
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
    { url: `${SITE_URL}/cheatsheet/`, lastModified: learnDate, changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE_URL}/map/`, lastModified: learnDate, changeFrequency: "monthly", priority: 0.4 },
    { url: `${SITE_URL}/me/`, lastModified: toolsDate, changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE_URL}/drill/`, lastModified: toolsDate, changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE_URL}/ask/`, lastModified: statusDate, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/status/`, lastModified: statusDate, changeFrequency: "daily", priority: 0.6 },
    { url: `${SITE_URL}/trace/`, lastModified: statusDate, changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/run/`, lastModified: statusDate, changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/runbook/`, lastModified: statusDate, changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/machines/`, lastModified: statusDate, changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE_URL}/system/`, lastModified: statusDate, changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE_URL}/verify/`, lastModified: statusDate, changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/accessibility/`, lastModified: new Date("2027-01-01"), changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE_URL}/reports/`, lastModified: new Date("2027-01-01"), changeFrequency: "monthly", priority: 0.6 },
    ...(reports as { reports: { month: string; draftedAt: string }[] }).reports.map((r) => ({
      url: `${SITE_URL}/reports/${r.month}/`,
      lastModified: new Date(r.draftedAt),
      changeFrequency: "yearly" as const,
      priority: 0.5,
    })),
    ...blogEntries,
    ...tagEntries,
    { url: `${SITE_URL}/writing/redis-keys-outage/`, lastModified, changeFrequency: "yearly", priority: 0.8 },
    { url: `${SITE_URL}/resume/`, lastModified, changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE_URL}/terminal/`, lastModified, changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE_URL}/3d/`, lastModified, changeFrequency: "yearly", priority: 0.5 },
    { url: `${SITE_URL}/colophon/`, lastModified, changeFrequency: "yearly", priority: 0.3 },
  ];
}

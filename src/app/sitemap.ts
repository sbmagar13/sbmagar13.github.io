import type { MetadataRoute } from "next";
import { getAllBlogPosts, getAllTags } from "@/lib/blog";

export const dynamic = "force-static";

const SITE_URL = "https://sagarbudhathoki.com";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date("2026-06-11");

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
    ...blogEntries,
    ...tagEntries,
    { url: `${SITE_URL}/writing/redis-keys-outage/`, lastModified, changeFrequency: "yearly", priority: 0.8 },
    { url: `${SITE_URL}/resume/`, lastModified, changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE_URL}/terminal/`, lastModified, changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE_URL}/colophon/`, lastModified, changeFrequency: "yearly", priority: 0.3 },
  ];
}

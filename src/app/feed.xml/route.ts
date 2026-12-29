import { getAllBlogPosts } from '@/lib/blog';

// Configure for static export
export const dynamic = 'force-static';

const SITE_URL = 'https://sagarbudhathoki.com';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export async function GET() {
  const posts = getAllBlogPosts();

  const items = posts
    .map(post => {
      const pubDate = new Date(post.date).toUTCString();
      const postUrl = `${SITE_URL}/blog/${post.slug}/`;
      return [
        '    <item>',
        `      <title>${escapeXml(post.title)}</title>`,
        `      <link>${postUrl}</link>`,
        `      <description>${escapeXml(post.excerpt)}</description>`,
        `      <pubDate>${pubDate}</pubDate>`,
        `      <guid isPermaLink="true">${postUrl}</guid>`,
        '    </item>',
      ].join('\n');
    })
    .join('\n');

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    `    <title>${escapeXml('Sagar Budhathoki, writing')}</title>`,
    `    <link>${SITE_URL}/</link>`,
    `    <description>${escapeXml('Notes from running a European SaaS on AWS from Kathmandu: Vim, shells, incidents, and the occasional postmortem.')}</description>`,
    '    <language>en</language>',
    `    <atom:link href="${SITE_URL}/feed.xml" rel="self" type="application/rss+xml" />`,
    items,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
    },
  });
}

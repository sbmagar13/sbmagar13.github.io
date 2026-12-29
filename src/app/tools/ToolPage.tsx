import type { Metadata } from 'next';
import type { ComponentType } from 'react';
import Link from '@/components/Site/Link';
import { PageShell, PageHeader } from '@/components/Site/Page';
import { SITE_URL, PERSON_ID, breadcrumb } from '@/lib/seo';
import { TOOLS, getTool } from './tools';
import dynamic from 'next/dynamic';
import tools from './tools.module.css';
import styles from './toolpage.module.css';

// Registry id to the component that draws it. The hub (all twelve on one
// page) and the per-tool pages both read this, so it is written once. Each
// tool is its own chunk, so a tool's page loads that tool and nothing else.
export const TOOL_COMPONENTS: Record<string, ComponentType> = {
  cron: dynamic(() => import('./Cron')),
  chmod: dynamic(() => import('./Chmod')),
  cidr: dynamic(() => import('./Cidr')),
  time: dynamic(() => import('./Time')),
  base64: dynamic(() => import('./Base64')),
  jwt: dynamic(() => import('./Jwt')),
  exit: dynamic(() => import('./Exit')),
  ports: dynamic(() => import('./Ports')),
  bytes: dynamic(() => import('./Bytes')),
  dig: dynamic(() => import('./Dig')),
  hash: dynamic(() => import('./Hash')),
  backoff: dynamic(() => import('./Backoff')),
};

// The description a tool page carries: the hub's one-line blurb and the lede
// that sits under the title, which between them say what it does and how.
export function toolDescription(id: string): string {
  const t = getTool(id);
  return `${t.blurb} ${t.lede}`;
}

// Metadata for a tool's own route, from the registry. The root layout's
// template adds the site name, so the tab reads "Cron explainer | Sagar
// Budhathoki". There is no per-tool card yet, so the site card stands in.
export function toolMetadata(id: string): Metadata {
  const t = getTool(id);
  const description = toolDescription(id);
  const url = `/tools/${id}/`;
  const image = { url: '/og-card.png', width: 1200, height: 630, alt: `${t.title}, a tool on sagarbudhathoki.com` };
  return {
    title: t.title,
    description,
    alternates: { canonical: url },
    openGraph: { type: 'website', title: t.title, description, url, images: [image] },
    twitter: { card: 'summary_large_image', title: t.title, description, images: [image.url] },
  };
}

// The frame around one tool on its own URL: a kicker back to the hub, the
// title, the registry lede, the tool in the same frame the hub uses, and the
// other eleven.
export default function ToolPage({ id }: { id: string }) {
  const t = getTool(id);
  const Tool = TOOL_COMPONENTS[id];
  const others = TOOLS.filter((x) => x.id !== id);
  const url = `${SITE_URL}/tools/${id}/`;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: t.title,
    description: toolDescription(id),
    url,
    applicationCategory: 'DeveloperApplication',
    operatingSystem: 'Any',
    isAccessibleForFree: true,
    author: { '@id': PERSON_ID },
  };
  const crumbs = breadcrumb([
    { name: 'Home', url: `${SITE_URL}/` },
    { name: 'Tools', url: `${SITE_URL}/tools/` },
    { name: t.title, url },
  ]);
  return (
    <PageShell current="play" wide>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(crumbs) }} />
      <PageHeader
        kicker={
          <span className={styles.kicker}>
            <Link href="/tools" className={styles.back}>
              Tools
            </Link>
            <span aria-hidden> / </span>
            <span>tool</span>
          </span>
        }
        title={t.title}
        lede={t.lede}
      />

      <div className={tools.frame}>
        <Tool />
      </div>

      <nav aria-label="More tools" className={styles.others} data-reveal="">
        <h2 className={styles.othersTitle}>More tools</h2>
        <ul className={styles.othersList}>
          {others.map((o) => (
            <li key={o.id}>
              <Link href={`/tools/${o.id}`} className={styles.otherLink}>
                {o.title}
              </Link>
              <span className={styles.otherBlurb}>{o.blurb}</span>
            </li>
          ))}
        </ul>
      </nav>
    </PageShell>
  );
}

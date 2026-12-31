// What this site stands on, as the providers themselves report it. GitHub's
// status page publishes two JSON files with CORS open: the overall
// indicator, and the state of each component. Pages is the one that matters
// here (and Fastly, which fronts Pages, publishes no such API; a Pages
// outage shows up as Pages). Pure parsing plus one browser-side loader;
// nothing about the visitor is sent, it is a plain GET of a public file.

export const GITHUB_STATUS_URL = 'https://www.githubstatus.com/api/v2/status.json';
export const GITHUB_COMPONENTS_URL = 'https://www.githubstatus.com/api/v2/components.json';
export const GITHUB_STATUS_PAGE = 'https://www.githubstatus.com/';

// The components this site depends on, in the order they are shown.
export const WATCHED = ['Pages', 'Actions', 'Packages', 'API Requests', 'Git Operations', 'Issues'] as const;

export type Indicator = 'none' | 'minor' | 'major' | 'critical' | 'maintenance' | 'unknown';

export interface Component {
  name: string;
  // operational, degraded_performance, partial_outage, major_outage, under_maintenance
  status: string;
}

export interface Upstream {
  indicator: Indicator;
  description: string;
  updatedAt: string | null;
  components: Component[];
  // Watched components that are not operational.
  degraded: Component[];
}

export const INDICATOR_WORD: Record<Indicator, string> = {
  none: 'all systems operational',
  minor: 'a minor incident',
  major: 'a major incident',
  critical: 'a critical incident',
  maintenance: 'maintenance under way',
  unknown: 'not known',
};

export function parseStatus(json: unknown): { indicator: Indicator; description: string; updatedAt: string | null } | null {
  const j = json as { status?: { indicator?: string; description?: string }; page?: { updated_at?: string } } | null;
  const ind = j?.status?.indicator;
  if (typeof ind !== 'string') return null;
  const indicator: Indicator = ['none', 'minor', 'major', 'critical', 'maintenance'].includes(ind) ? (ind as Indicator) : 'unknown';
  return {
    indicator,
    description: typeof j?.status?.description === 'string' ? j.status.description : INDICATOR_WORD[indicator],
    updatedAt: typeof j?.page?.updated_at === 'string' ? j.page.updated_at : null,
  };
}

/** The watched components, in WATCHED order; ones the page does not list
 *  are left out rather than guessed. */
export function parseComponents(json: unknown): Component[] {
  const list = (json as { components?: { name?: string; status?: string }[] } | null)?.components;
  if (!Array.isArray(list)) return [];
  const out: Component[] = [];
  for (const name of WATCHED) {
    const c = list.find((x) => x && x.name === name && typeof x.status === 'string');
    if (c) out.push({ name, status: c.status as string });
  }
  return out;
}

export function componentWord(status: string): string {
  switch (status) {
    case 'operational':
      return 'operational';
    case 'degraded_performance':
      return 'degraded';
    case 'partial_outage':
      return 'partial outage';
    case 'major_outage':
      return 'major outage';
    case 'under_maintenance':
      return 'maintenance';
    default:
      return status.replace(/_/g, ' ');
  }
}

/** Both files, in the browser. The components are optional: with only the
 *  first file the overall indicator still stands. */
export async function loadUpstream(): Promise<Upstream | null> {
  try {
    const res = await fetch(GITHUB_STATUS_URL, { cache: 'no-store' });
    if (!res.ok) return null;
    const status = parseStatus(await res.json());
    if (!status) return null;
    let components: Component[] = [];
    try {
      const c = await fetch(GITHUB_COMPONENTS_URL, { cache: 'no-store' });
      if (c.ok) components = parseComponents(await c.json());
    } catch {
      // the indicator alone is still an answer
    }
    return { ...status, components, degraded: components.filter((c) => c.status !== 'operational') };
  } catch {
    return null;
  }
}

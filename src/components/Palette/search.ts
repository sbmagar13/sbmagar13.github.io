// The palette's matcher. Pure: items in, ranked items out. Tokens are ANDed;
// each token scores against the title first, then the extra keys, then the
// hint, and the best match wins for that token. Numbers and paths get a
// straight answer ("6379" is the Redis port, "/play" is the arcade).

import type { Group, Item } from './index';

export interface Prepared {
  item: Item;
  title: string;
  titleWords: string[];
  keyWords: string[];
  keys: string;
  hint: string;
  href: string;
}

export interface Hit {
  item: Item;
  score: number;
}

const GROUP_WEIGHT: Record<Group, number> = {
  page: 10,
  play: 8,
  tool: 8,
  learn: 8,
  action: 7,
  post: 5,
  term: 5,
  // "137" means the exit code before it means the NetBIOS port.
  exit: 8,
  port: 4,
  code: 4,
  fact: 3,
};

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’'"]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function words(s: string): string[] {
  return s.split(/[^a-z0-9.+/@*]+/).filter(Boolean);
}

export function prepare(items: Item[]): Prepared[] {
  return items.map((item) => {
    const title = normalize(item.title);
    const keys = normalize(item.keys ?? '');
    return {
      item,
      title,
      titleWords: words(title),
      keyWords: words(keys),
      keys,
      hint: normalize(item.hint),
      href: item.href.toLowerCase(),
    };
  });
}

export function tokenize(query: string): string[] {
  return normalize(query).split(' ').filter(Boolean);
}

function tokenScore(p: Prepared, t: string): number {
  if (t.startsWith('/')) return p.href.startsWith(t) ? 90 : 0;
  if (p.title === t) return 140;
  if (p.title.startsWith(t)) return 100;
  // A number is a number wherever it sits in the title.
  if (p.titleWords.some((w) => w === t)) return /^\d+$/.test(t) ? 100 : 90;
  if (p.titleWords.some((w) => w.startsWith(t))) return 80;
  if (p.keyWords.some((w) => w === t)) return 70;
  if (p.title.includes(t)) return 60;
  if (p.keyWords.some((w) => w.startsWith(t))) return 50;
  if (p.keys.includes(t)) return 40;
  if (p.hint.includes(t)) return 25;
  return 0;
}

export function scoreItem(p: Prepared, tokens: string[]): number {
  let total = 0;
  for (const t of tokens) {
    const s = tokenScore(p, t);
    if (s === 0) return 0;
    total += s;
  }
  // Shorter titles read as the more direct answer.
  return total + GROUP_WEIGHT[p.item.group] - Math.min(p.title.length, 60) / 20;
}

export function search(prepared: Prepared[], query: string, limit = 10): Hit[] {
  const tokens = tokenize(query);
  if (tokens.length === 0) return [];
  const hits: Hit[] = [];
  for (const p of prepared) {
    const score = scoreItem(p, tokens);
    if (score > 0) hits.push({ item: p.item, score });
  }
  hits.sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title));
  return hits.slice(0, limit);
}

// Where each token first appears in the title, for the highlight. Ranges
// never overlap; later tokens that land inside an earlier one are dropped.
export function matchRanges(title: string, tokens: string[]): [number, number][] {
  const low = normalize(title);
  // normalize() can change length (quotes, accents); only highlight when it
  // did not, so the ranges line up with the original string.
  if (low.length !== title.length) return [];
  const out: [number, number][] = [];
  for (const t of tokens) {
    if (t.startsWith('/')) continue;
    const i = low.indexOf(t);
    if (i < 0) continue;
    const range: [number, number] = [i, i + t.length];
    if (out.some(([a, b]) => range[0] < b && range[1] > a)) continue;
    out.push(range);
  }
  return out.sort((a, b) => a[0] - b[0]);
}

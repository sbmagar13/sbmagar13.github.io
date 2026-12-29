// Pure helpers for the glossary: sorting, grouping, filtering, counting.
// No DOM, no React, so a node script can check them.

import type { Term } from './content';

// Lower case, accents folded, apostrophes dropped (so "conway's", "conways"
// and the curly form all meet), whitespace collapsed.
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’']/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function sortTerms(terms: readonly Term[]): Term[] {
  return [...terms].sort((a, b) =>
    normalize(a.term).localeCompare(normalize(b.term), 'en', { numeric: true, sensitivity: 'base' }),
  );
}

// The index letter for a term: its first character, or '#' for anything
// that does not start with a letter.
export function letterOf(term: string): string {
  const c = normalize(term).charAt(0);
  return /[a-z]/.test(c) ? c.toUpperCase() : '#';
}

export function letterId(letter: string): string {
  return `letter-${letter === '#' ? 'other' : letter.toLowerCase()}`;
}

export interface Group {
  letter: string;
  terms: Term[];
}

// Consecutive runs of the same letter; expects sorted input.
export function groupByLetter(terms: readonly Term[]): Group[] {
  const out: Group[] = [];
  for (const t of terms) {
    const letter = letterOf(t.term);
    const last = out[out.length - 1];
    if (last && last.letter === letter) last.terms.push(t);
    else out.push({ letter, terms: [t] });
  }
  return out;
}

export function lettersOf(terms: readonly Term[]): string[] {
  return [...new Set(terms.map((t) => letterOf(t.term)))];
}

// What the filter searches: the term, its slug, its definition and tags.
export function haystack(t: Term): string {
  return normalize([t.term, t.slug.replace(/-/g, ' '), t.definition, ...t.tags].join(' '));
}

// Every whitespace-separated token of the query must appear somewhere.
export function filterTerms(terms: readonly Term[], query: string): Term[] {
  const tokens = normalize(query).split(' ').filter(Boolean);
  if (tokens.length === 0) return [...terms];
  return terms.filter((t) => {
    const h = haystack(t);
    return tokens.every((tok) => h.includes(tok));
  });
}

export function countLabel(shown: number, total: number, query: string): string {
  if (normalize(query) === '') return `${total} terms`;
  if (shown === 0) return 'No match';
  return shown === 1 ? '1 match' : `${shown} match`;
}

// A random term, never the one just shown when there is a choice.
export function pickRandom(terms: readonly Term[], rand: () => number = Math.random, avoid?: string): Term | null {
  if (terms.length === 0) return null;
  const pool = terms.length > 1 && avoid ? terms.filter((t) => t.slug !== avoid) : terms;
  const i = Math.min(pool.length - 1, Math.floor(rand() * pool.length));
  return pool[i];
}

export function isKebab(slug: string): boolean {
  return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug);
}

// Characters the house style forbids in user-facing text: em and en dashes,
// exclamation marks, and anything in the emoji blocks.
export function forbiddenIn(text: string): string[] {
  const found: string[] = [];
  if (/[–—]/.test(text)) found.push('dash');
  if (/!/.test(text)) found.push('exclamation');
  if (/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u.test(text)) found.push('emoji');
  return found;
}

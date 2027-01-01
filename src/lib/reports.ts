// =============================================================================
// The monthly reviews. The system drafts one on the first of each month
// (scripts/report.mjs, on the reports branch) from the probe log, the deploy
// log, the incidents, the quality runs and the journeys; the drafts come
// into the build as src/data/reports.json. The human's part, the decisions,
// is a plain Markdown file per month in content/reports/ on main. Server
// only: reads the filesystem at build time, ships nothing to the browser.
// =============================================================================

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import data from '@/data/reports.json';

export interface ReportSummary {
  // "2026-12"
  month: string;
  // "December 2026"
  title: string;
  // ISO timestamp of the draft.
  draftedAt: string;
  // Whether content/reports/<month>.md exists on this checkout.
  hasNotes: boolean;
}

export interface Report extends ReportSummary {
  // The draft with its own h1, byline and Decisions section removed; the
  // page renders those itself.
  markdown: string;
  // The human's notes for the month, raw Markdown, or null before they are
  // written.
  notes: string | null;
}

interface RawReport {
  month: string;
  title: string;
  draftedAt: string;
  markdown: string;
}

const RAW: RawReport[] = (data as { reports?: RawReport[] }).reports ?? [];

export const REPORTS_BRANCH_URL = 'https://github.com/sbmagar13/sbmagar13.github.io/tree/reports';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const SHORT_MONTHS = MONTHS.map((m) => m.slice(0, 3));

// "2026-12" to "December 2026". Anything that is not YYYY-MM comes back as
// it was, so a bad key still renders something rather than throwing.
export function monthLabel(month: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m) return month;
  const index = Number(m[2]) - 1;
  if (index < 0 || index > 11) return month;
  return `${MONTHS[index]} ${m[1]}`;
}

// An ISO timestamp to "1 Jan 2027, 10:53 UTC". Always UTC, so the build
// and the tests agree wherever they run.
export function formatDrafted(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${d.getUTCDate()} ${SHORT_MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${hh}:${mm} UTC`;
}

// Drop the draft's first h1 and, when one follows it directly, the italic
// byline under it ("_Drafted by the system on ..._"). The page has a title
// and a lede of its own for both. Anything else is left alone, and a draft
// without an h1 comes back unchanged.
export function stripTitle(markdown: string): string {
  const lines = markdown.split('\n');
  let i = 0;
  while (i < lines.length && lines[i].trim() === '') i += 1;
  if (i >= lines.length || !/^#\s+/.test(lines[i])) return markdown;
  i += 1;
  while (i < lines.length && lines[i].trim() === '') i += 1;
  if (i < lines.length && /^[_*][^_*].*[^_*][_*]$/.test(lines[i].trim())) {
    i += 1;
    while (i < lines.length && lines[i].trim() === '') i += 1;
  }
  return lines.slice(i).join('\n');
}

// Drop the draft's own "## Decisions" section, from that heading to the
// next h2 or the end of the document. The page renders the decisions from
// the human's notes instead.
export function stripDecisions(markdown: string): string {
  const lines = markdown.split('\n');
  const start = lines.findIndex((line) => /^##\s+Decisions\s*$/.test(line.trim()));
  if (start === -1) return markdown;
  let end = start + 1;
  while (end < lines.length && !/^##\s+/.test(lines[end])) end += 1;
  const kept = [...lines.slice(0, start), ...lines.slice(end)];
  while (kept.length && kept[kept.length - 1].trim() === '') kept.pop();
  return kept.join('\n') + '\n';
}

function notesPath(month: string): string {
  return join(process.cwd(), 'content', 'reports', `${month}.md`);
}

function readNotes(month: string): string | null {
  // Month keys come from the JSON, but guard the path anyway.
  if (!/^\d{4}-\d{2}$/.test(month)) return null;
  const file = notesPath(month);
  if (!existsSync(file)) return null;
  const text = readFileSync(file, 'utf8');
  return text.trim() === '' ? null : text;
}

// Every drafted month, newest first.
export function getReports(): ReportSummary[] {
  return [...RAW]
    .sort((a, b) => (a.month < b.month ? 1 : a.month > b.month ? -1 : 0))
    .map((r) => ({
      month: r.month,
      title: r.title || monthLabel(r.month),
      draftedAt: r.draftedAt,
      hasNotes: readNotes(r.month) !== null,
    }));
}

// One month's review, or null when nothing was drafted for it.
export function getReport(month: string): Report | null {
  const raw = RAW.find((r) => r.month === month);
  if (!raw) return null;
  const notes = readNotes(month);
  return {
    month: raw.month,
    title: raw.title || monthLabel(raw.month),
    draftedAt: raw.draftedAt,
    hasNotes: notes !== null,
    markdown: stripDecisions(stripTitle(raw.markdown)),
    notes,
  };
}

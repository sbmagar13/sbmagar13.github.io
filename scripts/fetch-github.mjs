// Build-time data fetch for the portfolio's "live" widgets.
//
// Pulls public GitHub stats (repo count + most recent push) for sbmagar13 and
// the newest blog post from content/blog/*.md frontmatter, then writes
// src/data/github.json so the app can import it statically (no runtime network).
//
// ROBUSTNESS: every network call is wrapped in try/catch. On ANY failure we
// keep whatever is already in src/data/github.json (read first, merge), print a
// warning, and never throw or write empty over good data. We always exit 0 so a
// flaky network can never break the build.

import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_PATH = path.join(ROOT, 'src', 'data', 'github.json');
const BLOG_DIR = path.join(ROOT, 'content', 'blog');

const GH_USER = 'sbmagar13';
// The site's own repository: its deploy log and probe log feed /status.
const SITE_REPO = 'sbmagar13/sbmagar13.github.io';
// Only the first line of a commit message is shown, and only this many runs.
const KEEP_DEPLOYS = 60;
const BLOG_BASE = 'https://blog.budhathokisagar.com.np';
const REQUEST_TIMEOUT_MS = 8000;

function warn(message) {
  console.warn(`[fetch-github] ${message}`);
}

function readExisting() {
  try {
    const text = fs.readFileSync(OUT_PATH, 'utf8');
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

async function fetchJson(url, extraHeaders = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'brain-portfolio-build',
        ...extraHeaders,
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} for ${url}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

// Parse the YAML-ish frontmatter block. We only need title (string) and date
// (string). Values may be quoted with single or double quotes.
function parseFrontmatter(text) {
  const match = text.match(/^---\s*\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return {};
  const out = {};
  for (const line of match[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
    if (!kv) continue;
    let value = kv[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    out[kv[1]] = value;
  }
  return out;
}

function findLatestPost() {
  try {
    const files = fs
      .readdirSync(BLOG_DIR)
      .filter((file) => file.endsWith('.md'));

    let best = null;
    for (const file of files) {
      const slug = file.replace(/\.md$/, '');
      const fm = parseFrontmatter(fs.readFileSync(path.join(BLOG_DIR, file), 'utf8'));
      if (!fm.title || !fm.date) continue;
      const time = new Date(fm.date).getTime();
      if (Number.isNaN(time)) continue;
      if (!best || time > best.time) {
        best = { title: fm.title, date: fm.date, slug, time };
      }
    }

    if (!best) return null;
    return {
      title: best.title,
      date: best.date,
      url: `${BLOG_BASE}/${best.slug}`,
    };
  } catch (error) {
    warn(`could not read blog frontmatter: ${error.message}`);
    return null;
  }
}

async function fetchPublicRepos() {
  try {
    const user = await fetchJson(`https://api.github.com/users/${GH_USER}`);
    return typeof user.public_repos === 'number' ? user.public_repos : null;
  } catch (error) {
    warn(`could not fetch public repo count: ${error.message}`);
    return null;
  }
}

async function fetchLatestCommit() {
  try {
    const events = await fetchJson(
      `https://api.github.com/users/${GH_USER}/events/public`
    );
    if (!Array.isArray(events)) return null;

    const push = events.find(
      (event) =>
        event &&
        event.type === 'PushEvent' &&
        event.payload &&
        Array.isArray(event.payload.commits) &&
        event.payload.commits.length > 0
    );
    if (!push) return null;

    const commits = push.payload.commits;
    const head = commits[commits.length - 1];
    const repo = push.repo && push.repo.name ? push.repo.name : '';
    const sha = head.sha || '';
    return {
      repo,
      message: head.message || '',
      date: push.created_at || '',
      url: repo && sha ? `https://github.com/${repo}/commit/${sha}` : '',
    };
  } catch (error) {
    warn(`could not fetch latest commit: ${error.message}`);
    return null;
  }
}

// The deploy log: the last completed runs of deploy.yml, reduced to what
// /status shows (the page refreshes this live; the snapshot is what the
// server renders). In CI the GITHUB_TOKEN keeps the call off the shared
// unauthenticated rate limit.
async function fetchDeploys() {
  try {
    const headers = process.env.GITHUB_TOKEN
      ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` }
      : {};
    const data = await fetchJson(
      // No status filter: that view of the API lags behind by hours.
      `https://api.github.com/repos/${SITE_REPO}/actions/workflows/deploy.yml/runs?per_page=${KEEP_DEPLOYS}`,
      headers
    );
    if (!Array.isArray(data.workflow_runs)) return null;
    return data.workflow_runs
      .filter(
        (r) => r.status === 'completed' && (r.conclusion === 'success' || r.conclusion === 'failure')
      )
      .map((r) => ({
        id: r.id,
        n: r.run_number,
        ok: r.conclusion === 'success',
        started: r.run_started_at || r.created_at,
        done: r.updated_at,
        commit: (r.head_commit && r.head_commit.timestamp) || r.run_started_at || r.created_at,
        sha: r.head_sha,
        msg: ((r.head_commit && r.head_commit.message) || '').split('\n')[0].trim(),
        url: r.html_url,
        branch: r.head_branch || 'main',
      }));
  } catch (error) {
    warn(`could not fetch the deploy log: ${error.message}`);
    return null;
  }
}

// The probe log's last row, so the home page can say "up" before the
// browser has fetched the whole log. Absent until the first probe has run.
async function fetchProbeSummary() {
  try {
    const log = await fetchJson(
      `https://raw.githubusercontent.com/${SITE_REPO}/status/probes.json`,
      { Accept: 'application/json' }
    );
    if (!Array.isArray(log.points) || !log.points.length) return null;
    const points = log.points;
    const last = points[points.length - 1];
    const ok = points.filter((p) => p[1] === 200).length;
    return {
      interval: log.interval,
      at: last[0],
      code: last[1],
      ttfb: last[2],
      total: last[3],
      probes: points.length,
      ok,
    };
  } catch (error) {
    warn(`could not fetch the probe log: ${error.message}`);
    return null;
  }
}

// Incidents: the issues the probe opens when a check fails and closes when
// it passes again (scripts/probe.mjs). Pull requests share the API and are
// dropped. The page refreshes this live; the snapshot is what the server
// renders.
async function fetchIncidents() {
  try {
    const headers = process.env.GITHUB_TOKEN
      ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` }
      : {};
    const data = await fetchJson(
      `https://api.github.com/repos/${SITE_REPO}/issues?labels=incident&state=all&per_page=20`,
      headers
    );
    if (!Array.isArray(data)) return null;
    return data
      .filter((i) => i && typeof i.number === 'number' && !i.pull_request)
      .map((i) => ({
        n: i.number,
        title: i.title,
        opened: i.created_at,
        closed: i.closed_at,
        url: i.html_url,
      }));
  } catch (error) {
    warn(`could not fetch the incident list: ${error.message}`);
    return null;
  }
}

// The newest quality run (Lighthouse and axe against the live site after
// the last deploy), so /status can show it before the browser fetches the
// whole log. Absent until the first run has been kept.
async function fetchQualitySummary() {
  try {
    const log = await fetchJson(
      `https://raw.githubusercontent.com/${SITE_REPO}/quality/quality.json`,
      { Accept: 'application/json' }
    );
    if (!Array.isArray(log.runs) || !log.runs.length) return null;
    const r = log.runs[log.runs.length - 1];
    return { sha: r.sha ?? null, at: r.at, lighthouse: r.lighthouse ?? {}, axe: r.axe ?? null, issue: r.issue ?? null, runs: log.runs.length };
  } catch (error) {
    warn(`could not fetch the quality log: ${error.message}`);
    return null;
  }
}

// The newest walk of the user journeys (scripts/journeys.mjs, the journeys
// branch), so /status can show it before the browser fetches the log.
// Absent until the first walk has been kept.
async function fetchJourneysSummary() {
  try {
    const log = await fetchJson(
      `https://raw.githubusercontent.com/${SITE_REPO}/journeys/journeys.json`,
      { Accept: 'application/json' }
    );
    if (!Array.isArray(log.runs) || !log.runs.length) return null;
    return log.runs[log.runs.length - 1];
  } catch (error) {
    warn(`could not fetch the journeys log: ${error.message}`);
    return null;
  }
}

// The monthly reviews: the index and each month's Markdown from the reports
// branch (scripts/report.mjs, .github/workflows/report.yml), written to
// src/data/reports.json for /reports to render. Kept as is when the branch
// cannot be read, so a flaky fetch never drops a month.
const REPORTS_PATH = path.join(ROOT, 'src', 'data', 'reports.json');
async function fetchReports() {
  try {
    const index = await fetchJson(
      `https://raw.githubusercontent.com/${SITE_REPO}/reports/index.json`,
      { Accept: 'application/json' }
    );
    if (!Array.isArray(index.reports)) return null;
    const reports = [];
    for (const r of index.reports) {
      if (!r || typeof r.month !== 'string') continue;
      const res = await fetch(`https://raw.githubusercontent.com/${SITE_REPO}/reports/${r.month}.md`, {
        headers: { 'User-Agent': 'brain-portfolio-build' },
      });
      if (!res.ok) continue;
      reports.push({ month: r.month, title: r.title, draftedAt: r.draftedAt, markdown: await res.text() });
    }
    reports.sort((a, b) => (a.month < b.month ? 1 : -1));
    return reports;
  } catch (error) {
    warn(`could not fetch the monthly reviews: ${error.message}`);
    return null;
  }
}

// The commit this build is of: the sha the deploy workflow is building (and
// the tag the container image gets), or HEAD when building by hand.
function buildInfo() {
  let sha = process.env.GITHUB_SHA || '';
  if (!sha) {
    try {
      sha = execSync('git rev-parse HEAD', { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] })
        .toString()
        .trim();
    } catch {
      sha = '';
    }
  }
  return sha ? { sha, at: new Date().toISOString() } : null;
}

async function main() {
  const existing = readExisting();

  // Start from existing good data, overwrite field-by-field only on success.
  const result = {
    latestCommit: existing.latestCommit ?? { repo: '', message: '', date: '', url: '' },
    publicRepos: typeof existing.publicRepos === 'number' ? existing.publicRepos : 0,
    latestPost: existing.latestPost ?? { title: '', url: '', date: '' },
    generatedAt: existing.generatedAt ?? '1970-01-01T00:00:00.000Z',
    deploys: Array.isArray(existing.deploys) ? existing.deploys : [],
    incidents: Array.isArray(existing.incidents) ? existing.incidents : [],
    probe: existing.probe ?? null,
    quality: existing.quality ?? null,
    journeys: existing.journeys ?? null,
    build: existing.build ?? null,
  };

  const [repos, commit, post, deploys, incidents, probe, quality, journeys] = await Promise.all([
    fetchPublicRepos(),
    fetchLatestCommit(),
    Promise.resolve(findLatestPost()),
    fetchDeploys(),
    fetchIncidents(),
    fetchProbeSummary(),
    fetchQualitySummary(),
    fetchJourneysSummary(),
  ]);

  if (repos !== null) result.publicRepos = repos;
  if (commit) result.latestCommit = commit;
  if (post) result.latestPost = post;
  if (deploys) result.deploys = deploys;
  if (incidents) result.incidents = incidents;
  if (probe) result.probe = probe;
  if (quality) result.quality = quality;
  if (journeys) result.journeys = journeys;
  const build = buildInfo();
  if (build) result.build = build;

  // Only stamp generatedAt when we actually wrote something fresh, so a fully
  // failed run leaves the previous timestamp honest.
  if (repos !== null || commit || post || deploys || probe) {
    result.generatedAt = new Date().toISOString();
  }

  const reports = await fetchReports();
  if (reports && reports.length) {
    try {
      fs.writeFileSync(REPORTS_PATH, `${JSON.stringify({ generatedAt: new Date().toISOString(), reports }, null, 2)}\n`);
      console.log(`[fetch-github] wrote reports.json (${reports.length} ${reports.length === 1 ? 'month' : 'months'})`);
    } catch (error) {
      warn(`could not write ${REPORTS_PATH}: ${error.message} (keeping existing file)`);
    }
  }

  try {
    fs.writeFileSync(OUT_PATH, `${JSON.stringify(result, null, 2)}\n`);
    console.log(
      `[fetch-github] wrote github.json (repos=${result.publicRepos}, commit=${
        result.latestCommit.message ? 'yes' : 'no'
      }, post=${result.latestPost.title ? 'yes' : 'no'}, deploys=${result.deploys.length}, incidents=${result.incidents.length}, probe=${
        result.probe ? 'yes' : 'no'
      }, quality=${result.quality ? 'yes' : 'no'}, journeys=${result.journeys ? 'yes' : 'no'}, build=${result.build ? result.build.sha.slice(0, 7) : 'none'})`
    );
  } catch (error) {
    warn(`could not write ${OUT_PATH}: ${error.message} (keeping existing file)`);
  }
}

main()
  .catch((error) => {
    // Belt and suspenders: nothing above should throw, but if it does we keep
    // the existing file untouched and still exit 0.
    warn(`unexpected failure, keeping existing github.json: ${error.message}`);
  })
  .finally(() => {
    process.exit(0);
  });

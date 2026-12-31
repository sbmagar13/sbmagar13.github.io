// The quality check behind the Quality section of /status. Runs on a
// GitHub-hosted runner after every successful deploy
// (.github/workflows/quality.yml), waits until the live site serves the
// commit that was just deployed, then measures it the way a visitor would
// see it: Lighthouse on a handful of pages, and axe on every page in the
// sitemap. The result is appended to quality.json on the `quality` branch,
// which the site reads back in the visitor's browser. Measured, not
// claimed; a bad score is kept, not hidden.
//
// Usage: node scripts/quality.mjs <out-file>
// Env:   SITE (default https://sagarbudhathoki.com),
//        EXPECT_SHA (wait until /version.json reports this commit; optional),
//        GITHUB_TOKEN (to read the previous file without the raw cache),
//        REPO (owner/name, default sbmagar13/sbmagar13.github.io),
//        CHROME_PATH (a Chrome or Chromium binary for Lighthouse; when unset,
//          Playwright's Chromium is used for both Lighthouse and axe),
//        LH_PAGES (comma list of paths, default below), AXE_LIMIT (max pages).

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SITE = (process.env.SITE || 'https://sagarbudhathoki.com').replace(/\/$/, '');
const REPO = process.env.REPO || 'sbmagar13/sbmagar13.github.io';
const EXPECT_SHA = process.env.EXPECT_SHA || '';
const TOKEN = process.env.GITHUB_TOKEN || '';
const OUT = process.argv[2];
const KEEP = 60;
const WAIT_MS = 8 * 60 * 1000;
const LH_PAGES = (process.env.LH_PAGES || '/,/work/,/play/,/learn/,/status/,/trace/').split(',').map((p) => p.trim()).filter(Boolean);
const AXE_LIMIT = Number(process.env.AXE_LIMIT || 120);
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'best-practice'];
const UA = 'sagarbudhathoki-quality (+https://sagarbudhathoki.com/status/)';

if (!OUT) {
  console.error('usage: node scripts/quality.mjs <out-file>');
  process.exit(2);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (m) => console.log(`[quality] ${m}`);

// ---- the previous file -----------------------------------------------------------

async function previous() {
  const headers = { 'User-Agent': UA };
  if (TOKEN) {
    try {
      const res = await fetch(`https://api.github.com/repos/${REPO}/contents/quality.json?ref=quality`, {
        headers: { ...headers, Authorization: `Bearer ${TOKEN}`, Accept: 'application/vnd.github.raw+json' },
      });
      if (res.status === 404) return null;
      if (res.ok) return await res.json();
      console.warn(`[quality] previous via api: HTTP ${res.status}`);
    } catch (e) {
      console.warn(`[quality] previous via api: ${e.message}`);
    }
  }
  try {
    const res = await fetch(`https://raw.githubusercontent.com/${REPO}/quality/quality.json`, { headers });
    if (res.status === 404) return null;
    if (res.ok) return await res.json();
    console.warn(`[quality] previous via raw: HTTP ${res.status}`);
  } catch (e) {
    console.warn(`[quality] previous via raw: ${e.message}`);
  }
  return null;
}

// ---- wait for the deploy to be live --------------------------------------------------

async function liveSha() {
  try {
    const res = await fetch(`${SITE}/version.json?t=${Date.now()}`, { headers: { 'User-Agent': UA }, cache: 'no-store' });
    if (!res.ok) return null;
    const j = await res.json();
    return typeof j.sha === 'string' ? j.sha : null;
  } catch {
    return null;
  }
}

async function waitForDeploy() {
  if (!EXPECT_SHA) {
    const sha = await liveSha();
    log(`no EXPECT_SHA; measuring whatever is live (${sha ? sha.slice(0, 7) : 'unknown sha'})`);
    return sha;
  }
  const t0 = Date.now();
  while (Date.now() - t0 < WAIT_MS) {
    const sha = await liveSha();
    if (sha === EXPECT_SHA) {
      log(`live site reports ${sha.slice(0, 7)} after ${Math.round((Date.now() - t0) / 1000)} s`);
      return sha;
    }
    await sleep(15_000);
  }
  const sha = await liveSha();
  console.warn(`[quality] the live site still reports ${sha ? sha.slice(0, 7) : 'nothing'} after ${WAIT_MS / 60000} min; measuring it anyway`);
  return sha;
}

// ---- Lighthouse --------------------------------------------------------------------------

function chromePath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  return chromium.executablePath();
}

function lighthouse(url) {
  const out = path.join(process.env.RUNNER_TEMP || '/tmp', `lh-${Buffer.from(url).toString('hex').slice(0, 24)}.json`);
  const flags = ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'].join(' ');
  try {
    execFileSync(
      'npx',
      ['--yes', 'lighthouse@12', url, '--quiet', `--chrome-flags=${flags}`, '--output=json', `--output-path=${out}`, '--only-categories=performance,accessibility,best-practices,seo'],
      { cwd: ROOT, stdio: ['ignore', 'ignore', 'pipe'], env: { ...process.env, CHROME_PATH: chromePath() }, timeout: 180_000 },
    );
    const r = JSON.parse(fs.readFileSync(out, 'utf8'));
    const c = r.categories;
    const a = r.audits;
    const score = (k) => (c[k] && typeof c[k].score === 'number' ? Math.round(c[k].score * 100) : null);
    const num = (k) => (a[k] && typeof a[k].numericValue === 'number' ? Math.round(a[k].numericValue * (k === 'cumulative-layout-shift' ? 1000 : 1)) / (k === 'cumulative-layout-shift' ? 1000 : 1) : null);
    return {
      perf: score('performance'),
      a11y: score('accessibility'),
      bp: score('best-practices'),
      seo: score('seo'),
      fcp: num('first-contentful-paint'),
      lcp: num('largest-contentful-paint'),
      tbt: num('total-blocking-time'),
      cls: num('cumulative-layout-shift'),
    };
  } catch (e) {
    console.warn(`[quality] lighthouse ${url}: ${String(e.stderr || e.message).slice(0, 300)}`);
    return null;
  }
}

// ---- axe ---------------------------------------------------------------------------------

async function sitemapPaths() {
  const res = await fetch(`${SITE}/sitemap.xml`, { headers: { 'User-Agent': UA }, cache: 'no-store' });
  if (!res.ok) throw new Error(`sitemap: HTTP ${res.status}`);
  const xml = await res.text();
  const paths = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim()).map((u) => u.replace(/^https?:\/\/[^/]+/, '') || '/');
  return [...new Set(paths)].slice(0, AXE_LIMIT);
}

async function axeAll(paths) {
  const axeSource = fs.readFileSync(path.join(ROOT, 'node_modules', 'axe-core', 'axe.min.js'), 'utf8');
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, userAgent: UA, serviceWorkers: 'block' });
  const totals = { critical: 0, serious: 0, moderate: 0, minor: 0 };
  const items = [];
  let checked = 0;
  let failed = 0;
  const queue = [...paths];
  const worker = async () => {
    for (;;) {
      const p = queue.shift();
      if (!p) return;
      const page = await ctx.newPage();
      try {
        // 'load', not 'networkidle': the 3D scene and the pages that measure
        // round trips keep the network busy and would never count as idle.
        await page.goto(`${SITE}${p}`, { waitUntil: 'load', timeout: 45_000 });
        await page.waitForTimeout(1500);
        await page.addScriptTag({ content: axeSource });
        const v = await page.evaluate(async (tags) => {
          const r = await window.axe.run(document, { runOnly: tags });
          return r.violations.map((x) => ({ id: x.id, impact: x.impact, nodes: x.nodes.length }));
        }, AXE_TAGS);
        checked += 1;
        for (const x of v) {
          if (x.impact in totals) totals[x.impact] += 1;
          items.push({ path: p, id: x.id, impact: x.impact, nodes: x.nodes });
        }
      } catch (e) {
        failed += 1;
        console.warn(`[quality] axe ${p}: ${String(e.message).slice(0, 120)}`);
      } finally {
        await page.close();
      }
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  await browser.close();
  const order = { critical: 0, serious: 1, moderate: 2, minor: 3 };
  items.sort((a, b) => (order[a.impact] ?? 9) - (order[b.impact] ?? 9) || b.nodes - a.nodes);
  return { pages: checked, failed, violations: totals, items: items.slice(0, 40) };
}

// ---- main ---------------------------------------------------------------------------------

const prev = await previous();
const file = { v: 1, site: SITE, runs: Array.isArray(prev?.runs) ? prev.runs : [] };

const sha = await waitForDeploy();
const at = new Date().toISOString();

const lighthouseResults = {};
for (const p of LH_PAGES) {
  const r = lighthouse(`${SITE}${p}`);
  if (r) lighthouseResults[p] = r;
  log(`lighthouse ${p}: ${r ? `perf ${r.perf} a11y ${r.a11y} bp ${r.bp} seo ${r.seo}` : 'failed'}`);
}

let axe = null;
try {
  const paths = await sitemapPaths();
  axe = await axeAll(paths);
  log(`axe: ${axe.pages} pages, ${axe.failed} could not be checked, violations critical ${axe.violations.critical} serious ${axe.violations.serious} moderate ${axe.violations.moderate} minor ${axe.violations.minor}`);
} catch (e) {
  console.warn(`[quality] axe: ${e.message}`);
}

file.runs.push({ sha, at, lighthouse: lighthouseResults, axe });
file.runs = file.runs.slice(-KEEP);
fs.writeFileSync(OUT, `${JSON.stringify(file)}\n`);
log(`wrote ${OUT} with ${file.runs.length} runs`);
process.exit(0);

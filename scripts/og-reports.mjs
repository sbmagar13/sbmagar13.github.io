// Renders the 1200x630 share image for /reports on the paper tokens: the
// title, the five things a review covers, and the line that says who writes
// which part. Run with `node scripts/og-reports.mjs`. Output:
// public/og/reports.png. Committed, not built.
import { chromium } from '@playwright/test';
import { writeFileSync, mkdirSync } from 'node:fs';

const PAPER = '#f4f2ed';
const PAPER2 = '#ece9e2';
const INK = '#1b1a17';
const INK2 = '#5a5750';
const INK3 = '#66615a';
const RULE = '#d8d3ca';
const SIGNAL = '#bd4111';

const SECTIONS = ['availability', 'incidents', 'delivery', 'quality', 'journeys'];

const rows = SECTIONS.map((s) => `<li><span class="ring"></span>${s}</li>`).join('');

const html = `<!doctype html><html><head>
<link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..700&family=IBM+Plex+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>
  html, body { margin:0; width:1200px; height:630px; background:${PAPER}; color:${INK}; font-family: Archivo, sans-serif; -webkit-font-smoothing: antialiased; }
  .wrap { position:relative; width:1200px; height:630px; box-sizing:border-box; padding:64px 72px; }
  .kicker { font-size:22px; color:${INK3}; font-variation-settings:'wdth' 92; margin:0 0 18px; }
  .title { font-size:84px; font-weight:600; letter-spacing:-0.024em; line-height:1; margin:0; font-variation-settings:'wdth' 110; }
  .row { display:flex; align-items:flex-start; gap:48px; margin:26px 0 0; }
  .blurb { flex:1; font-size:27px; line-height:1.4; color:${INK2}; margin:4px 0 0; max-width:30ch; }
  .list { flex:none; width:400px; box-sizing:border-box; margin:0; padding:20px 28px; border:2px solid ${RULE}; border-radius:6px; background:${PAPER2}; list-style:none; }
  .list li { display:flex; align-items:center; gap:16px; padding:7px 0; font-family:'IBM Plex Mono', monospace; font-size:26px; letter-spacing:0.01em; color:${INK}; }
  .list li + li { border-top:2px solid ${RULE}; }
  .ring { display:inline-block; width:16px; height:16px; border-radius:50%; border:2px solid ${INK3}; background:transparent; }
  .list li:first-child .ring { border-color:${SIGNAL}; }
  .foot { position:absolute; left:72px; right:72px; bottom:40px; font-size:22px; color:${INK3}; }
  .foot b { color:${INK}; font-weight:600; }
</style></head><body><div class="wrap">
  <p class="kicker">Reports, on sagarbudhathoki.com</p>
  <h1 class="title">The monthly review</h1>
  <div class="row">
    <p class="blurb">On the first of the month the system reads its own logs and writes up the month before. A person writes the decisions.</p>
    <ul class="list">${rows}</ul>
  </div>
  <div class="foot"><b>sagarbudhathoki.com/reports</b>, drafted by the system, decided by a human</div>
</div></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.setContent(html, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
mkdirSync('public/og', { recursive: true });
writeFileSync('public/og/reports.png', await page.screenshot({ type: 'png' }));
await browser.close();
console.log('wrote public/og/reports.png');

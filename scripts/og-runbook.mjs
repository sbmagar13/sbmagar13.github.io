// Renders the 1200x630 share image for /runbook on the paper tokens: the
// title, five rows with hollow circles and the five questions, and the line
// that says the checks run in the browser. Run with
// `node scripts/og-runbook.mjs`. Output: public/og/runbook.png. Committed,
// not built.
import { chromium } from '@playwright/test';
import { writeFileSync, mkdirSync } from 'node:fs';

const PAPER = '#f4f2ed';
const PAPER2 = '#ece9e2';
const INK = '#1b1a17';
const INK2 = '#5a5750';
const INK3 = '#66615a';
const RULE = '#d8d3ca';

const QUESTIONS = [
  'Is it DNS?',
  'Is the edge answering?',
  'Did the last deploy go through?',
  'Is the probe alive, and what does it say?',
  'Is it GitHub?',
];

const rows = QUESTIONS.map((q) => `<li class="row"><span class="ring"></span><span class="q">${q}</span></li>`).join('');

const html = `<!doctype html><html><head>
<link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..700&family=IBM+Plex+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>
  html, body { margin:0; width:1200px; height:630px; background:${PAPER}; color:${INK}; font-family: Archivo, sans-serif; -webkit-font-smoothing: antialiased; }
  .wrap { position:relative; width:1200px; height:630px; box-sizing:border-box; padding:64px 72px; }
  .kicker { font-size:22px; color:${INK3}; font-variation-settings:'wdth' 92; margin:0 0 18px; }
  .title { font-size:84px; font-weight:600; letter-spacing:-0.024em; line-height:1; margin:0; font-variation-settings:'wdth' 110; }
  .rows { list-style:none; margin:36px 0 0; padding:0; border-top:2px solid ${RULE}; }
  .row { display:flex; align-items:center; gap:22px; padding:15px 0; border-bottom:2px solid ${RULE}; }
  .ring { flex:none; width:22px; height:22px; border-radius:50%; border:2.5px solid ${INK3}; background:${PAPER2}; }
  .q { font-size:29px; color:${INK2}; font-variation-settings:'wdth' 100; }
  .foot { position:absolute; left:72px; right:72px; bottom:40px; font-size:22px; color:${INK3}; }
  .foot b { color:${INK}; font-weight:600; }
  .foot .mono { font-family:'IBM Plex Mono', monospace; }
</style></head><body><div class="wrap">
  <p class="kicker">Runbook, on sagarbudhathoki.com</p>
  <h1 class="title">If this site is down</h1>
  <ol class="rows">${rows}</ol>
  <div class="foot"><b>sagarbudhathoki.com/runbook</b>, the checks run in your browser</div>
</div></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.setContent(html, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
mkdirSync('public/og', { recursive: true });
writeFileSync('public/og/runbook.png', await page.screenshot({ type: 'png' }));
await browser.close();
console.log('wrote public/og/runbook.png');

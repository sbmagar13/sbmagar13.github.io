// Renders the 1200x630 share image for /status on the paper tokens: the
// title, a thirty-day strip, and the line that says what is measured. Run
// with `node scripts/og-status.mjs`. Output: public/og/status.png.
// Committed, not built.
import { chromium } from '@playwright/test';
import { writeFileSync, mkdirSync } from 'node:fs';

const PAPER = '#f4f2ed';
const PAPER2 = '#ece9e2';
const PAPER3 = '#e2ded5';
const INK = '#1b1a17';
const INK2 = '#5a5750';
const INK3 = '#66615a';
const RULE = '#d8d3ca';
const SIGNAL = '#bd4111';

// A schematic of the strip, not data: thirty full columns and today's mark.
const bars = Array.from(
  { length: 30 },
  (_, i) => `<span class="day${i === 29 ? ' today' : ''}"><span class="bar"></span></span>`,
).join('');

const html = `<!doctype html><html><head>
<link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..700&family=IBM+Plex+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>
  html, body { margin:0; width:1200px; height:630px; background:${PAPER}; color:${INK}; font-family: Archivo, sans-serif; -webkit-font-smoothing: antialiased; }
  .wrap { position:relative; width:1200px; height:630px; box-sizing:border-box; padding:64px 72px; }
  .kicker { font-size:22px; color:${INK3}; font-variation-settings:'wdth' 92; margin:0 0 18px; }
  .title { font-size:84px; font-weight:600; letter-spacing:-0.024em; line-height:1; margin:0; font-variation-settings:'wdth' 110; }
  .blurb { font-size:27px; line-height:1.4; color:${INK2}; margin:22px 0 0; max-width:40ch; }
  .tiles { display:flex; gap:14px; margin:30px 0 0; }
  .tile { flex:1; box-sizing:border-box; padding:18px 20px; border:2px solid ${RULE}; border-radius:6px; background:${PAPER2}; }
  .k { display:block; font-family:'IBM Plex Mono', monospace; font-size:15px; letter-spacing:0.04em; text-transform:uppercase; color:${INK3}; }
  .v { display:block; margin-top:8px; font-family:'IBM Plex Mono', monospace; font-size:40px; font-weight:500; letter-spacing:-0.02em; color:${INK}; }
  .v .dot { display:inline-block; width:16px; height:16px; border-radius:50%; background:${SIGNAL}; margin-right:12px; vertical-align:4px; }
  .strip { display:flex; gap:5px; height:36px; margin:14px 0 0; padding:10px 12px; border:2px solid ${RULE}; border-radius:6px; background:${PAPER2}; }
  .day { position:relative; flex:1; border-radius:2px; background:${PAPER3}; overflow:hidden; }
  .bar { position:absolute; inset:0; background:${INK2}; transform-origin: bottom center; }
  .today::after { content:''; position:absolute; left:50%; top:3px; width:5px; height:5px; margin-left:-2.5px; border-radius:50%; background:${PAPER}; }
  .foot { position:absolute; left:72px; right:72px; bottom:40px; font-size:22px; color:${INK3}; }
  .foot b { color:${INK}; font-weight:600; }
</style></head><body><div class="wrap">
  <p class="kicker">Status, on sagarbudhathoki.com</p>
  <h1 class="title">This site has an SLO</h1>
  <p class="blurb">99.9 percent over a rolling thirty days, measured every fifteen minutes. The error budget and the deploy log, live.</p>
  <div class="tiles">
    <div class="tile"><span class="k">Objective</span><span class="v"><span class="dot"></span>99.9%</span></div>
    <div class="tile"><span class="k">Window</span><span class="v">30 days</span></div>
    <div class="tile"><span class="k">Error budget</span><span class="v">43.2 min</span></div>
  </div>
  <div class="strip">${bars}</div>
  <div class="foot"><b>sagarbudhathoki.com/status</b>, measured, not claimed</div>
</div></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.setContent(html, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
mkdirSync('public/og', { recursive: true });
writeFileSync('public/og/status.png', await page.screenshot({ type: 'png' }));
await browser.close();
console.log('wrote public/og/status.png');

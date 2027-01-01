// Renders the 1200x630 share image for /accessibility on the paper tokens:
// the title, the three things the page promises, and the address. Run with
// `node scripts/og-accessibility.mjs`. Output: public/og/accessibility.png.
// Committed, not built.
import { chromium } from '@playwright/test';
import { writeFileSync, mkdirSync } from 'node:fs';

const PAPER = '#f4f2ed';
const PAPER2 = '#ece9e2';
const INK = '#1b1a17';
const INK2 = '#5a5750';
const INK3 = '#66615a';
const RULE = '#d8d3ca';
const SIGNAL = '#bd4111';

const html = `<!doctype html><html><head>
<link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..700&family=IBM+Plex+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>
  html, body { margin:0; width:1200px; height:630px; background:${PAPER}; color:${INK}; font-family: Archivo, sans-serif; -webkit-font-smoothing: antialiased; }
  .wrap { position:relative; width:1200px; height:630px; box-sizing:border-box; padding:64px 72px; }
  .kicker { font-size:22px; color:${INK3}; font-variation-settings:'wdth' 92; margin:0 0 18px; }
  .title { font-size:84px; font-weight:600; letter-spacing:-0.024em; line-height:1; margin:0; font-variation-settings:'wdth' 110; }
  .blurb { font-size:27px; line-height:1.4; color:${INK2}; margin:22px 0 0; max-width:42ch; }
  .tiles { display:flex; gap:14px; margin:34px 0 0; }
  .tile { flex:1; box-sizing:border-box; padding:20px 22px 22px; border:2px solid ${RULE}; border-radius:6px; background:${PAPER2}; }
  .k { display:block; font-family:'IBM Plex Mono', monospace; font-size:15px; letter-spacing:0.04em; text-transform:uppercase; color:${INK3}; }
  .v { display:block; margin-top:10px; font-family:'IBM Plex Mono', monospace; font-size:38px; font-weight:500; letter-spacing:-0.02em; color:${INK}; line-height:1.1; }
  .v .dot { display:inline-block; width:16px; height:16px; border-radius:50%; background:${SIGNAL}; margin-right:12px; vertical-align:4px; }
  .foot { position:absolute; left:72px; right:72px; bottom:40px; font-size:22px; color:${INK3}; }
  .foot b { color:${INK}; font-weight:600; }
</style></head><body><div class="wrap">
  <p class="kicker">Accessibility, on sagarbudhathoki.com</p>
  <h1 class="title">Measured, not claimed</h1>
  <p class="blurb">The target is WCAG 2.1 AA. After every deploy, Lighthouse and axe grade the live pages, and the result is shown, whatever it is.</p>
  <div class="tiles">
    <div class="tile"><span class="k">The target</span><span class="v"><span class="dot"></span>WCAG 2.1 AA</span></div>
    <div class="tile"><span class="k">After every deploy</span><span class="v">every page</span></div>
    <div class="tile"><span class="k">Listed, not hidden</span><span class="v">findings</span></div>
  </div>
  <div class="foot"><b>sagarbudhathoki.com/accessibility</b></div>
</div></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.setContent(html, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
mkdirSync('public/og', { recursive: true });
writeFileSync('public/og/accessibility.png', await page.screenshot({ type: 'png' }));
await browser.close();
console.log('wrote public/og/accessibility.png');

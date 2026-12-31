// Renders the 1200x630 share image for /machines on the paper tokens: the
// title and three requests in a mono box. Run with
// `node scripts/og-machines.mjs`. Output: public/og/machines.png.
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

const COMMANDS = [
  'curl https://sagarbudhathoki.com/resume.txt',
  'curl https://sagarbudhathoki.com/search.json',
  'curl https://sagarbudhathoki.com/openapi.json',
];

const lines = COMMANDS.map((c) => `<span class="line"><span class="prompt">$ </span>${c}</span>`).join('');

const html = `<!doctype html><html><head>
<link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..700&family=IBM+Plex+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>
  html, body { margin:0; width:1200px; height:630px; background:${PAPER}; color:${INK}; font-family: Archivo, sans-serif; -webkit-font-smoothing: antialiased; }
  .wrap { position:relative; width:1200px; height:630px; box-sizing:border-box; padding:64px 72px; }
  .kicker { font-size:22px; color:${INK3}; font-variation-settings:'wdth' 92; margin:0 0 18px; }
  .title { font-size:78px; font-weight:600; letter-spacing:-0.024em; line-height:1.02; margin:0; font-variation-settings:'wdth' 110; max-width:16ch; }
  .box { margin:40px 0 0; padding:26px 30px; border:2px solid ${RULE}; border-radius:6px; background:${PAPER2}; }
  .line { display:block; font-family:'IBM Plex Mono', monospace; font-size:28px; line-height:1.7; color:${INK}; white-space:pre; }
  .prompt { color:${SIGNAL}; }
  .foot { position:absolute; left:72px; right:72px; bottom:40px; font-size:22px; color:${INK3}; }
  .foot b { color:${INK}; font-weight:600; }
  .sub { color:${INK2}; }
</style></head><body><div class="wrap">
  <p class="kicker">For machines, on sagarbudhathoki.com</p>
  <h1 class="title">Everything here a program can read</h1>
  <div class="box">${lines}</div>
  <div class="foot"><b>sagarbudhathoki.com/machines</b>, <span class="sub">no keys, no login</span></div>
</div></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.setContent(html, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
mkdirSync('public/og', { recursive: true });
writeFileSync('public/og/machines.png', await page.screenshot({ type: 'png' }));
await browser.close();
console.log('wrote public/og/machines.png');

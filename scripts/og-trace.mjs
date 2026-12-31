// Renders the 1200x630 share image for /trace on the paper tokens: the
// title and a schematic of the three hops (browser, Fastly cache node,
// GitHub Pages) joined by lines, with no numbers and no sample data. Run
// with `node scripts/og-trace.mjs`. Output: public/og/trace.png.
// Committed, not built.
import { chromium } from '@playwright/test';
import { writeFileSync, mkdirSync } from 'node:fs';

const PAPER = '#f4f2ed';
const PAPER2 = '#faf9f6';
const INK = '#1b1a17';
const INK2 = '#5a5750';
const INK3 = '#66615a';
const SIGNAL = '#bd4111';

const html = `<!doctype html><html><head>
<link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..700&family=IBM+Plex+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>
  html, body { margin:0; width:1200px; height:630px; background:${PAPER}; color:${INK}; font-family: Archivo, sans-serif; -webkit-font-smoothing: antialiased; }
  .wrap { position:relative; width:1200px; height:630px; box-sizing:border-box; padding:64px 72px; }
  .kicker { font-size:22px; color:${INK3}; font-variation-settings:'wdth' 92; margin:0 0 18px; }
  .title { font-size:84px; font-weight:600; letter-spacing:-0.024em; line-height:1; margin:0; font-variation-settings:'wdth' 110; }
  .blurb { font-size:27px; line-height:1.4; color:${INK2}; margin:22px 0 0; max-width:44ch; }
  .schema { position:relative; display:flex; align-items:center; justify-content:space-between; margin:56px 0 0; padding:0 12px; }
  .node { position:relative; z-index:1; display:flex; flex-direction:column; align-items:center; gap:14px; width:260px; }
  .dot { width:22px; height:22px; border-radius:50%; background:${INK}; box-shadow:0 0 0 6px ${PAPER}; }
  .dot.you { background:${SIGNAL}; }
  .dot.origin { background:${PAPER2}; border:3px solid ${INK}; box-sizing:border-box; }
  .name { font-size:30px; font-weight:600; letter-spacing:-0.01em; font-variation-settings:'wdth' 104; }
  .what { font-family:'IBM Plex Mono', monospace; font-size:17px; letter-spacing:0.04em; text-transform:uppercase; color:${INK3}; }
  .line { position:absolute; top:10px; height:2px; background:${INK}; }
  .line.a { left:142px; width:388px; background:${SIGNAL}; }
  .line.b { left:670px; width:388px; background-image:repeating-linear-gradient(to right, ${INK2} 0 10px, transparent 10px 20px); background-color:transparent; }
  .foot { position:absolute; left:72px; right:72px; bottom:40px; font-size:22px; color:${INK3}; }
  .foot b { color:${INK}; font-weight:600; }
</style></head><body><div class="wrap">
  <p class="kicker">Trace, on sagarbudhathoki.com</p>
  <h1 class="title">Your request, traced</h1>
  <p class="blurb">The hops between you and this page, as a small distributed trace, and whether the origin was asked at all.</p>
  <div class="schema">
    <span class="line a"></span>
    <span class="line b"></span>
    <div class="node"><span class="dot you"></span><span class="name">You</span><span class="what">browser</span></div>
    <div class="node"><span class="dot"></span><span class="name">Edge</span><span class="what">Fastly cache node</span></div>
    <div class="node"><span class="dot origin"></span><span class="name">Origin</span><span class="what">GitHub Pages</span></div>
  </div>
  <div class="foot"><b>sagarbudhathoki.com/trace</b>, measured in your browser</div>
</div></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.setContent(html, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
mkdirSync('public/og', { recursive: true });
writeFileSync('public/og/trace.png', await page.screenshot({ type: 'png' }));
await browser.close();
console.log('wrote public/og/trace.png');

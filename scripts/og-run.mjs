// Renders the 1200x630 share image for /run on the paper tokens: the
// title, the docker command in a box, and three tiles that say what the
// image is. Run with `node scripts/og-run.mjs`. Output: public/og/run.png.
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
  .title { font-size:76px; font-weight:600; letter-spacing:-0.024em; line-height:1; margin:0; font-variation-settings:'wdth' 110; }
  .blurb { font-size:27px; line-height:1.4; color:${INK2}; margin:22px 0 0; max-width:44ch; }
  .cmd { display:flex; align-items:center; gap:16px; margin:30px 0 0; padding:22px 22px; border:2px solid ${RULE}; border-radius:6px; background:${PAPER2}; font-family:'IBM Plex Mono', monospace; font-size:23px; font-weight:500; letter-spacing:-0.01em; white-space:nowrap; }
  .cmd .prompt { color:${SIGNAL}; }
  .tiles { display:flex; gap:14px; margin:18px 0 0; }
  .tile { flex:1; box-sizing:border-box; padding:16px 20px; border:2px solid ${RULE}; border-radius:6px; background:${PAPER2}; }
  .k { display:block; font-family:'IBM Plex Mono', monospace; font-size:15px; letter-spacing:0.04em; text-transform:uppercase; color:${INK3}; }
  .v { display:block; margin-top:8px; font-family:'IBM Plex Mono', monospace; font-size:30px; font-weight:500; letter-spacing:-0.02em; color:${INK}; white-space:nowrap; }
  .foot { position:absolute; left:72px; right:72px; bottom:40px; font-size:22px; color:${INK3}; }
  .foot b { color:${INK}; font-weight:600; }
</style></head><body><div class="wrap">
  <p class="kicker">Run, on sagarbudhathoki.com</p>
  <h1 class="title">This site ships as an image</h1>
  <p class="blurb">The same export, behind nginx, for two architectures, pushed to the GitHub registry on every deploy.</p>
  <div class="cmd"><span class="prompt">$</span><span>docker run --rm -p 8080:8080 ghcr.io/sbmagar13/sagarbudhathoki.com</span></div>
  <div class="tiles">
    <div class="tile"><span class="k">Platforms</span><span class="v">amd64 and arm64</span></div>
    <div class="tile"><span class="k">Serves as</span><span class="v">non-root nginx</span></div>
    <div class="tile"><span class="k">Attested</span><span class="v">signed provenance</span></div>
  </div>
  <div class="foot"><b>sagarbudhathoki.com/run</b>, pull it and it works offline</div>
</div></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.setContent(html, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
mkdirSync('public/og', { recursive: true });
writeFileSync('public/og/run.png', await page.screenshot({ type: 'png' }));
await browser.close();
console.log('wrote public/og/run.png');

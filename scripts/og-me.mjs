// Renders the 1200x630 share image for /me: the halftone portrait with every
// layer pulled, beside the image name, on the paper tokens. The portrait is
// the same sampling the page does, so the card matches the screen. Run from
// the repo root: `node scripts/og-me.mjs`. Output: public/og/me.png.
// Committed, not built.
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const photo = readFileSync('public/me/portrait-s.jpg').toString('base64');
const PAPER = '#f4f2ed';
const INK = '#1b1a17';
const INK2 = '#5a5750';
const INK3 = '#66615a';
const RULE = '#d8d3ca';
const SIGNAL = '#bd4111';

const html = `<!doctype html><html><head>
<link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..700&family=IBM+Plex+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>
  html, body { margin:0; width:1200px; height:630px; background:${PAPER}; color:${INK}; font-family: Archivo, sans-serif; -webkit-font-smoothing: antialiased; }
  .wrap { position:relative; width:1200px; height:630px; box-sizing:border-box; padding:64px 72px; display:grid; grid-template-columns: 1fr 318px; column-gap:64px; align-items:center; }
  .kicker { font-size:22px; color:${INK3}; font-variation-settings:'wdth' 92; margin:0 0 18px; }
  .title { font-size:92px; font-weight:600; letter-spacing:-0.024em; line-height:1; margin:0; font-variation-settings:'wdth' 110; font-family:'IBM Plex Mono', monospace; letter-spacing:-0.03em; }
  .blurb { font-size:27px; line-height:1.4; color:${INK2}; margin:24px 0 0; max-width:30ch; }
  .frame { border:2px solid ${RULE}; border-radius:6px; width:318px; height:424px; overflow:hidden; background:#faf9f6; }
  canvas { display:block; }
  .foot { position:absolute; left:72px; bottom:44px; font-size:22px; color:${INK3}; font-family:'IBM Plex Mono', monospace; }
  .foot b { color:${INK}; font-weight:500; }
  .rule { position:absolute; left:72px; right:72px; bottom:92px; height:2px; background:${RULE}; }
</style></head><body><div class="wrap">
  <div><p class="kicker">The image, on sagarbudhathoki.com</p><h1 class="title">sagar:latest</h1>
  <p class="blurb">Me, as a container image. Twelve layers, each a true thing, each pulled from a different room of this site.</p></div>
  <div class="frame"><canvas id="c" width="636" height="848" style="width:318px;height:424px"></canvas></div>
  <div class="rule"></div><div class="foot"><b>$ docker pull sagar:latest</b>&nbsp;&nbsp;12 layers, one picture</div>
</div>
<script>
  const img = new Image();
  img.onload = () => {
    const cols = 64, rows = 85;
    const mid = document.createElement('canvas'); mid.width = cols * 3; mid.height = rows * 3;
    const m = mid.getContext('2d'); m.imageSmoothingQuality = 'high'; m.drawImage(img, 0, 0, mid.width, mid.height);
    const small = document.createElement('canvas'); small.width = cols; small.height = rows;
    const s = small.getContext('2d'); s.imageSmoothingQuality = 'high'; s.drawImage(mid, 0, 0, cols, rows);
    const d = s.getImageData(0, 0, cols, rows).data;
    const c = document.getElementById('c'); const ctx = c.getContext('2d');
    const cell = 636 / cols; const maxR = cell * 0.58;
    ctx.fillStyle = '${INK}'; ctx.beginPath();
    for (let i = 0; i < cols * rows; i++) {
      let l = (0.2126 * d[i*4] + 0.7152 * d[i*4+1] + 0.0722 * d[i*4+2]) / 255;
      l = Math.min(1, Math.max(0, (l - 0.5) * 1.3 + 0.5));
      const r = maxR * Math.pow(1 - l, 0.9);
      if (r < 0.4) continue;
      const x = ((i % cols) + 0.5) * cell, y = (Math.floor(i / cols) + 0.5) * cell;
      ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, Math.PI * 2);
    }
    ctx.fill();
    document.body.dataset.ready = '';
  };
  img.src = 'data:image/jpeg;base64,${photo}';
</script></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.setContent(html, { waitUntil: 'networkidle' });
await page.waitForSelector('body[data-ready]');
await page.evaluate(() => document.fonts.ready);
mkdirSync('public/og', { recursive: true });
writeFileSync('public/og/me.png', await page.screenshot({ type: 'png' }));
await browser.close();
console.log('wrote public/og/me.png');

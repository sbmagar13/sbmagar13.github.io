// Renders the 1200x630 share image for /system on the paper tokens: the
// title, a schematic of the three lanes as small rounded boxes joined by
// lines with the node titles only (no states, no numbers), and the line
// that says every light is live. Run with `node scripts/og-system.mjs`.
// Output: public/og/system.png. Committed, not built.
import { chromium } from '@playwright/test';
import { writeFileSync, mkdirSync } from 'node:fs';

const PAPER = '#f4f2ed';
const PAPER2 = '#ece9e2';
const PAPER3 = '#e2ded5';
const INK = '#1b1a17';
const INK2 = '#5a5750';
const INK3 = '#66615a';
const RULE = '#d8d3ca';

// The schematic's own canvas: four columns, three rows, a GitHub band in
// an L behind Pages and the lower two rows.
const BOX_W = 228;
const BOX_H = 54;
const COL = [0, 276, 552, 828];
const ROW = [0, 124, 248];

const NODES = [
  ['You', 0, 0],
  ['Fastly edge', 1, 0],
  ['GitHub Pages', 2, 0],
  ['main branch', 0, 1],
  ['Deploy workflow', 1, 1],
  ['Container image', 2, 1],
  ['Quality workflow', 3, 1],
  ['Probe workflow', 0, 2],
  ['status branch', 1, 2],
  ['Incident issues', 2, 2],
  ['Status page', 3, 2],
];

const x = (c) => COL[c];
const y = (r) => ROW[r];
const cx = (c) => COL[c] + BOX_W / 2;
const cy = (r) => ROW[r] + BOX_H / 2;

// Polylines in canvas units, routed the way the page routes them.
const LINES = [
  [[x(0) + BOX_W, cy(0)], [x(1), cy(0)]],
  [[x(1) + BOX_W, cy(0)], [x(2), cy(0)]],
  [[x(0) + BOX_W, cy(1)], [x(1), cy(1)]],
  [[cx(1) - 24, y(1)], [cx(1) - 24, y(0) + BOX_H + 28], [cx(2), y(0) + BOX_H + 28], [cx(2), y(0) + BOX_H]],
  [[x(1) + BOX_W, cy(1)], [x(2), cy(1)]],
  [[cx(1) + 24, y(1)], [cx(1) + 24, y(1) - 16], [cx(3), y(1) - 16], [cx(3), y(1)]],
  [[cx(3), y(1) + BOX_H], [cx(3), y(2)]],
  [[x(0) + BOX_W, cy(2)], [x(1), cy(2)]],
  [[cx(1) + 24, y(2)], [cx(1) + 24, y(2) - 34], [cx(3) - 24, y(2) - 34], [cx(3) - 24, y(2)]],
  [[cx(0), y(2) + BOX_H], [cx(0), y(2) + BOX_H + 26], [cx(2), y(2) + BOX_H + 26], [cx(2), y(2) + BOX_H]],
  [[cx(1) - 24, y(2)], [cx(1) - 24, y(2) - 34], [-30, y(2) - 34], [-30, cy(0)], [x(0), cy(0)]],
];

const band = `${x(2) - 14},-14 ${x(3) + BOX_W + 14},-14 ${x(3) + BOX_W + 14},${y(2) + BOX_H + 14} ${x(0) - 14},${y(2) + BOX_H + 14} ${x(0) - 14},${y(1) - 46} ${x(2) - 14},${y(1) - 46}`;

const boxes = NODES.map(
  ([title, c, r]) =>
    `<rect x="${x(c)}" y="${y(r)}" width="${BOX_W}" height="${BOX_H}" rx="6"/><text x="${cx(c)}" y="${cy(r) + 7}" text-anchor="middle">${title}</text>`,
).join('');

const lines = LINES.map((pts) => `<polyline points="${pts.map(([px, py]) => `${px},${py}`).join(' ')}" marker-end="url(#a)"/>`).join('');

const svg = `<svg viewBox="-44 -24 1144 356" width="1056" xmlns="http://www.w3.org/2000/svg">
  <defs><marker id="a" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0.5 L7.5 4 L0 7.5 Z" fill="${INK2}"/></marker></defs>
  <polygon points="${band}" fill="${PAPER3}" stroke="${RULE}" stroke-width="2" stroke-linejoin="round"/>
  <text x="${x(3)}" y="${cy(0) + 7}" class="band">GitHub</text>
  <g fill="none" stroke="${INK2}" stroke-width="2" stroke-linejoin="round">${lines}</g>
  <g class="boxes">${boxes}</g>
</svg>`;

const html = `<!doctype html><html><head>
<link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..700&family=IBM+Plex+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>
  html, body { margin:0; width:1200px; height:630px; background:${PAPER}; color:${INK}; font-family: Archivo, sans-serif; -webkit-font-smoothing: antialiased; }
  .wrap { position:relative; width:1200px; height:630px; box-sizing:border-box; padding:56px 72px; }
  .kicker { font-size:22px; color:${INK3}; font-variation-settings:'wdth' 92; margin:0 0 16px; }
  .title { font-size:84px; font-weight:600; letter-spacing:-0.024em; line-height:1; margin:0; font-variation-settings:'wdth' 110; }
  svg { display:block; margin:26px 0 0; }
  .boxes rect { fill:${PAPER2}; stroke:${RULE}; stroke-width:2; }
  .boxes text { font-family: Archivo, sans-serif; font-size:20px; font-weight:600; fill:${INK}; letter-spacing:-0.01em; }
  .band { font-family:'IBM Plex Mono', monospace; font-size:17px; letter-spacing:0.06em; text-transform:uppercase; fill:${INK3}; }
  .foot { position:absolute; left:72px; right:72px; bottom:40px; font-size:22px; color:${INK3}; }
  .foot b { color:${INK}; font-weight:600; }
</style></head><body><div class="wrap">
  <p class="kicker">System, on sagarbudhathoki.com</p>
  <h1 class="title">How this site runs</h1>
  ${svg}
  <div class="foot"><b>sagarbudhathoki.com/system</b>, every light is live</div>
</div></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.setContent(html, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
mkdirSync('public/og', { recursive: true });
writeFileSync('public/og/system.png', await page.screenshot({ type: 'png' }));
await browser.close();
console.log('wrote public/og/system.png');

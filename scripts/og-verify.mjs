// Renders the 1200x630 share image for /verify on the paper tokens: the
// title, the one equation the page checks in mono, three rows with hollow
// circles for the manifest, the attestation and the transparency log, and
// the line that says the hashing happens in the browser. Run with
// `node scripts/og-verify.mjs`. Output: public/og/verify.png. Committed,
// not built.
import { chromium } from '@playwright/test';
import { writeFileSync, mkdirSync } from 'node:fs';

const PAPER = '#f4f2ed';
const PAPER2 = '#ece9e2';
const INK = '#1b1a17';
const INK2 = '#5a5750';
const INK3 = '#66615a';
const RULE = '#d8d3ca';

const STEPS = ['manifest', 'attestation', 'transparency log'];

const rows = STEPS.map((s) => `<li class="row"><span class="ring"></span><span class="q">${s}</span></li>`).join('');

const html = `<!doctype html><html><head>
<link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..700&family=IBM+Plex+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>
  html, body { margin:0; width:1200px; height:630px; background:${PAPER}; color:${INK}; font-family: Archivo, sans-serif; -webkit-font-smoothing: antialiased; }
  .wrap { position:relative; width:1200px; height:630px; box-sizing:border-box; padding:64px 72px; }
  .kicker { font-size:22px; color:${INK3}; font-variation-settings:'wdth' 92; margin:0 0 18px; }
  .title { font-size:84px; font-weight:600; letter-spacing:-0.024em; line-height:1; margin:0; font-variation-settings:'wdth' 110; }
  .eq { display:inline-block; margin:34px 0 0; padding:14px 20px; border:2px solid ${RULE}; border-radius:6px; background:${PAPER2}; font-family:'IBM Plex Mono', monospace; font-size:28px; font-weight:500; letter-spacing:-0.01em; color:${INK}; }
  .rows { list-style:none; margin:26px 0 0; padding:0; border-top:2px solid ${RULE}; max-width:560px; }
  .row { display:flex; align-items:center; gap:22px; padding:13px 0; border-bottom:2px solid ${RULE}; }
  .ring { flex:none; width:22px; height:22px; border-radius:50%; border:2.5px solid ${INK3}; background:${PAPER2}; }
  .q { font-size:28px; color:${INK2}; font-variation-settings:'wdth' 100; }
  .foot { position:absolute; left:72px; right:72px; bottom:40px; font-size:22px; color:${INK3}; }
  .foot b { color:${INK}; font-weight:600; }
</style></head><body><div class="wrap">
  <p class="kicker">Verify, on sagarbudhathoki.com</p>
  <h1 class="title">Is this the real site?</h1>
  <div class="eq">sha256(integrity.json) = attested digest</div>
  <ol class="rows">${rows}</ol>
  <div class="foot"><b>sagarbudhathoki.com/verify</b>, hashed in your browser</div>
</div></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.setContent(html, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
mkdirSync('public/og', { recursive: true });
writeFileSync('public/og/verify.png', await page.screenshot({ type: 'png' }));
await browser.close();
console.log('wrote public/og/verify.png');

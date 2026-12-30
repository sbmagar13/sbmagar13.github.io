// Renders the 1200x630 share image for the home page: the platform model,
// drawn as the page draws it, on the paper tokens. Run from the repo root:
// `node scripts/og-home.mjs`. Output: public/og-card.png. Committed, not built.
import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';

const PAPER = '#f4f2ed';
const PAPER2 = '#faf9f6';
const INK = '#1b1a17';
const INK2 = '#5a5750';
const INK3 = '#66615a';
const RULE = '#d8d3ca';
const SIGNAL = '#bd4111';

const box = (name, sub, extra = '') => `<div class="box ${extra}"><b>${name}</b><span>${sub}</span></div>`;

const html = `<!doctype html><html><head>
<link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..700&family=IBM+Plex+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>
  html, body { margin:0; width:1200px; height:630px; background:${PAPER}; color:${INK}; font-family: Archivo, sans-serif; -webkit-font-smoothing: antialiased; }
  .wrap { position:relative; width:1200px; height:630px; box-sizing:border-box; padding:56px 72px; display:grid; grid-template-columns: 1fr 440px; column-gap:64px; }
  .name { font-size:26px; font-weight:600; margin:0; letter-spacing:-0.01em; }
  .role { font-size:22px; color:${INK2}; margin:4px 0 0; }
  .title { font-size:104px; font-weight:600; letter-spacing:-0.03em; line-height:0.95; margin:44px 0 0; font-variation-settings:'wdth' 110; }
  .blurb { font-size:23px; line-height:1.4; color:${INK2}; margin:28px 0 0; max-width:34ch; }
  .foot { position:absolute; left:72px; bottom:44px; font-size:20px; color:${INK3}; font-family:'IBM Plex Mono', monospace; display:flex; gap:40px; }
  .foot b { color:${SIGNAL}; font-weight:500; }
  .right { display:grid; grid-template-rows: auto auto auto; row-gap:18px; align-content:center; }
  .region { border:1.5px solid ${RULE}; border-radius:6px; background:${PAPER2}; padding:14px 16px 16px; }
  .region.live { border-color:${INK}; }
  .region.standby { border-style:dashed; }
  .head { display:flex; justify-content:space-between; align-items:baseline; font-size:16px; color:${INK2}; margin-bottom:12px; }
  .head b { color:${INK}; font-family:'IBM Plex Mono', monospace; font-weight:500; margin-right:8px; }
  .head .tag { color:${INK3}; font-size:14px; }
  .head .tag.hot { color:${SIGNAL}; }
  .row { display:flex; gap:10px; justify-content:center; }
  .row + .row { margin-top:10px; }
  .box { border:1px solid ${RULE}; border-radius:4px; background:${PAPER}; padding:6px 10px; min-width:52px; display:grid; row-gap:2px; }
  .box b { font-size:15px; font-weight:500; }
  .box span { font-size:11px; color:${INK3}; }
  .box.dark { border-style:dashed; color:${INK3}; }
  .box.dark span { color:${SIGNAL}; }
  .you { position:absolute; left:560px; top:118px; border:1.5px solid ${SIGNAL}; border-radius:4px; background:${PAPER2}; padding:8px 12px; font-size:14px; color:${INK2}; }
  .you b { display:block; color:${SIGNAL}; font-weight:500; font-size:15px; }
  .wire { position:absolute; left:690px; top:134px; width:60px; height:2px; background:${INK}; }
  .wire::after { content:''; position:absolute; right:-4px; top:-3px; width:8px; height:8px; border-radius:50%; background:${INK}; }
</style></head><body><div class="wrap">
  <div>
    <p class="name">Sagar Budhathoki</p>
    <p class="role">Senior DevOps / SRE engineer, Kathmandu</p>
    <h1 class="title">Go on.<br>Break it.</h1>
    <p class="blurb">The home page is a working model of the platform I keep running: three regions, a failover, and a pager that lives somewhere else.</p>
  </div>
  <div class="right">
    <div class="region live"><div class="head"><span><b>eu-north-1</b>Stockholm</span><span class="tag">serving you</span></div>
      <div class="row">${box('ALB', '3/3 healthy')}</div>
      <div class="row">${box('app-1', 'ok')}${box('app-2', 'ok')}${box('app-3', 'ok')}</div>
      <div class="row">${box('Redis', 'ok')}${box('Aurora', 'writer')}${box('Grafana, Loki', 'watching')}</div>
    </div>
    <div class="region standby"><div class="head"><span><b>eu-west-1</b>Dublin</span><span class="tag hot">dark</span></div>
      <div class="row">${box('ALB', 'dark', 'dark')}</div>
      <div class="row">${box('Redis', 'dark', 'dark')}${box('Aurora', 'dark', 'dark')}</div>
    </div>
    <div class="region"><div class="head"><span><b>eu-central-1</b>Frankfurt</span><span class="tag">watching</span></div>
      <div class="row">${box('OneUptime', 'status page, on-call')}${box('Sagar', 'asleep, probably')}</div>
    </div>
  </div>
  <div class="you"><b>you</b>203 ms to Stockholm</div><div class="wire"></div>
  <div class="foot"><span>sagarbudhathoki.com</span><span>downtime you caused: <b>0 s</b></span></div>
</div></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.setContent(html, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
writeFileSync('public/og-card.png', await page.screenshot({ type: 'png' }));
await browser.close();
console.log('wrote public/og-card.png');

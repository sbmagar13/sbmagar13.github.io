// Renders a 1200x630 share image for each game on /play (and one for the hub)
// from the same glyphs the hub cards use, on the paper tokens. Run with the
// dev server up: `node scripts/og-play.mjs [http://localhost:4711]`. Output:
// public/og/play-<slug>.png and public/og/play.png. Committed, not built.
import { chromium } from '@playwright/test';
import { writeFileSync, mkdirSync } from 'node:fs';

const base = process.argv[2] || 'http://localhost:4711';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.goto(`${base}/play/`, { waitUntil: 'networkidle' });

// Pull each card's glyph markup and copy from the live hub so nothing is
// maintained twice.
const cards = await page.evaluate(() =>
  [...document.querySelectorAll('li a[href^="/play/"]')]
    .filter((a) => a.querySelector('svg'))
    .map((a) => ({
      slug: a.getAttribute('href').replace(/^\/play\//, '').replace(/\/$/, ''),
      svg: a.querySelector('svg').outerHTML,
      title: a.querySelector('span span').textContent.replace(/done today$/, '').trim(),
      blurb: a.querySelectorAll('span > span')[1]?.textContent ?? '',
    })),
);

const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
const PAPER = '#f4f2ed';
const INK = '#1b1a17';
const INK2 = '#5a5750';
const INK3 = '#66615a';
const RULE = '#d8d3ca';
const SIGNAL = '#bd4111';

const head = `<link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..700&family=IBM+Plex+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>
  :root { --paper:${PAPER}; --ink:${INK}; --ink-2:${INK2}; --ink-3:${INK3}; --rule:${RULE}; --signal:${SIGNAL}; --font-plex-mono:'IBM Plex Mono'; }
  html, body { margin:0; width:1200px; height:630px; background:var(--paper); color:var(--ink); font-family: Archivo, sans-serif; -webkit-font-smoothing: antialiased; }
  .wrap { position:relative; width:1200px; height:630px; box-sizing:border-box; padding:64px 72px; display:grid; grid-template-columns: 1fr 440px; column-gap:56px; align-items:center; }
  .kicker { font-size:22px; color:var(--ink-3); font-variation-settings:'wdth' 92; margin:0 0 18px; }
  .title { font-size:88px; font-weight:600; letter-spacing:-0.024em; line-height:1; margin:0; font-variation-settings:'wdth' 110; }
  .blurb { font-size:28px; line-height:1.4; color:var(--ink-2); margin:24px 0 0; max-width:30ch; }
  .glyph { border:2px solid var(--rule); border-radius:6px; aspect-ratio:16/9; width:440px; color:var(--ink); }
  .glyph svg { display:block; width:100%; height:100%; }
  .live { fill:var(--signal); stroke:var(--signal); }
  .foot { position:absolute; left:72px; bottom:44px; font-size:22px; color:var(--ink-3); }
  .foot b { color:var(--ink); font-weight:600; }
  .rule { position:absolute; left:72px; right:72px; bottom:92px; height:2px; background:var(--rule); }
  .grid { display:grid; grid-template-columns:repeat(3, 1fr); gap:18px; }
  .grid .glyph { width:auto; }
</style>`;

function pageFor(card) {
  const svg = card.svg.replace(/class="[^"]*"/g, 'class="live"');
  return `<!doctype html><html><head>${head}</head><body><div class="wrap">
    <div><p class="kicker">Play, on sagarbudhathoki.com</p><h1 class="title">${card.title}</h1><p class="blurb">${card.blurb}</p></div>
    <div class="glyph">${svg}</div>
    <div class="rule"></div><div class="foot"><b>sagarbudhathoki.com/play</b>, nothing to install, works on a phone</div>
  </div></body></html>`;
}

function hubPage(all) {
  const tiles = all.map((c) => `<div class="glyph">${c.svg.replace(/class="[^"]*"/g, 'class="live"')}</div>`).join('');
  return `<!doctype html><html><head>${head}<style>.wrap{grid-template-columns:1fr 520px}.grid .glyph{aspect-ratio:16/9}</style></head><body><div class="wrap">
    <div><p class="kicker">sagarbudhathoki.com</p><h1 class="title">Play</h1><p class="blurb">${WORDS[all.length] ?? all.length} small games for the long tail of an on-call night. Dailies, streaks, and links to challenge a friend.</p></div>
    <div class="grid">${tiles}</div>
    <div class="rule"></div><div class="foot"><b>sagarbudhathoki.com/play</b>, nothing to install, works on a phone</div>
  </div></body></html>`;
}

mkdirSync('public/og', { recursive: true });
for (const card of cards) {
  await page.setContent(pageFor(card), { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `public/og/play-${card.slug}.png` });
  console.log('wrote', `public/og/play-${card.slug}.png`);
}
await page.setContent(hubPage(cards), { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: 'public/og/play.png' });
console.log('wrote public/og/play.png');

// The field guide: text cards with a measured-looking number as the figure.
const LEARN = [
  { slug: 'request', kind: 'measured live', title: 'This page, timed', blurb: 'What happened between you pressing enter and this sentence appearing, measured in your own browser.', figure: 'DNS 12 ms · TCP 31 ms · TLS 45 ms · first byte 80 ms', mono: 'dns  tcp  tls  ttfb  paint' },
  { slug: 'latency', kind: 'interactive', title: 'The latency ladder', blurb: 'From a nanosecond in the CPU cache to a packet crossing the Atlantic, on one scale.', mono: '1 ns   100 ns   16 us   500 us   150 ms' },
  { slug: 'nines', kind: 'interactive', title: 'The nines', blurb: 'What 99.9% actually buys you, in minutes you are allowed to be down.', mono: '99.9%  =  8 h 46 min a year' },
  { slug: 'handshake', kind: 'interactive', title: 'The handshake', blurb: 'Every message between your browser and a server before the first byte, drawn with your own round trip.', mono: 'DNS 1 · TCP 1 · TLS 1.3 1 · request 1 · first byte 120 ms' },
  { slug: 'glossary', kind: 'reference', title: 'Words we say on call', blurb: 'Every term from an incident channel, defined once, with the line nobody puts in the docs.', mono: 'SLO  error budget  thundering herd  split brain' },
];
function learnPage(p, kicker = `Learn, a field guide on sagarbudhathoki.com. ${p.kind}`, foot = '<b>sagarbudhathoki.com/learn</b>, every number names its source') {
  return `<!doctype html><html><head>${head}<style>
    .wrap{grid-template-columns:1fr}
    .mono{margin-top:36px;padding:22px 26px;border:2px solid var(--rule);border-radius:6px;font-family:'IBM Plex Mono',monospace;font-size:30px;color:var(--ink);display:inline-block}
    .mono b{color:var(--signal);font-weight:500}
  </style></head><body><div class="wrap">
    <div><p class="kicker">${kicker}</p><h1 class="title">${p.title}</h1><p class="blurb" style="max-width:34ch">${p.blurb}</p><div class="mono">${p.mono.replace(/(\d[\d.]*\s?(ns|us|ms|%|h|min)?)/g, '<b>$1</b>')}</div></div>
    <div class="rule"></div><div class="foot">${foot}</div>
  </div></body></html>`;
}
for (const p of LEARN) {
  await page.setContent(learnPage(p), { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `public/og/learn-${p.slug}.png` });
  console.log('wrote', `public/og/learn-${p.slug}.png`);
}
await page.setContent(learnPage({ kind: 'five pages', title: 'Learn', blurb: 'How the internet actually works, measured from your chair where it can be. Four interactive pages and one true thing a day.', mono: 'request  latency  nines  glossary' }), { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: 'public/og/learn.png' });
console.log('wrote public/og/learn.png');
// Round four: the cheat sheet and the map, as text cards.
await page.setContent(learnPage({ title: 'Cheat sheet', blurb: 'The numbers that come up every week, on one printable page, every one from a named source.', mono: '137 = 128 + 9 · 6379 redis · 99.9% = 8 h 46 min · */5 * * * *' }, 'One page, for the wall. sagarbudhathoki.com', '<b>sagarbudhathoki.com/cheatsheet</b>, print it, pin it, pretend you never look at it'), { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: 'public/og/cheatsheet.png' });
console.log('wrote public/og/cheatsheet.png');
await page.setContent(learnPage({ title: 'Map', blurb: 'Every room on this site, on one floor. The ones you have been in are inked, in your browser only.', mono: '■ /play/ping   □ /learn/nines   ■ /404' }, 'The premises. sagarbudhathoki.com', '<b>sagarbudhathoki.com/map</b>, there is a stamp for every room'), { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: 'public/og/map.png' });
console.log('wrote public/og/map.png');
await page.setContent(learnPage({ title: 'A pager goes off', blurb: 'Five real steps across this site, against the clock: take the page, check DNS, find the bad commit, read the real postmortem, write yours up. Your time is your MTTR.', mono: '01 page  02 dig  03 bisect  04 read  05 write up' }, 'The drill. sagarbudhathoki.com', '<b>sagarbudhathoki.com/drill</b>, the clock lives in your browser'), { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: 'public/og/drill.png' });
console.log('wrote public/og/drill.png');
writeFileSync('public/og/.gitkeep', '');
await browser.close();

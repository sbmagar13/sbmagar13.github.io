import { GAMES } from '@/app/play/games';
import { LEARN } from '@/app/learn/pages';
import { TOOLS } from '@/app/tools/tools';
import { TERMS } from '@/app/learn/glossary/content';
import { CODES } from '@/app/play/status/content';
import { PORTS } from '@/app/tools/lib/ports';
import { SIGNALS, describeExit } from '@/app/tools/lib/exit';
import { FACTS } from '@/data/facts';
import { getAllBlogPosts } from '@/lib/blog';
import type { Item } from '@/components/Palette';

// The index behind the palette (Cmd K). Built once at export time from the
// same registries the pages render from, so nothing is typed twice. Fetched
// the first time the palette opens, never before.
export const dynamic = 'force-static';

function clip(s: string, n: number): string {
  const t = s.replace(/\s+/g, ' ').trim();
  if (t.length <= n) return t;
  const cut = t.slice(0, n);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), n - 20))}…`;
}

const PAGES: Item[] = [
  { id: 'home', title: 'Go on. Break it.', hint: 'The home page: a working model of the platform, with the controls to take it down.', group: 'page', href: '/', keys: 'home start platform model outage chaos region failover' },
  { id: 'work', title: 'Work', hint: 'Every real project, war story, milestone and skill.', group: 'page', href: '/work', keys: 'projects experience career war stories skills' },
  { id: 'blog', title: 'Writing', hint: 'Posts, in Markdown, on the usual subjects.', group: 'page', href: '/blog', keys: 'blog posts articles' },
  { id: 'play', title: 'Play', hint: 'Ten small games, dailies, streaks and challenge links.', group: 'page', href: '/play', keys: 'games arcade dailies' },
  { id: 'learn', title: 'Learn', hint: 'The field guide: five explainers and one true thing a day.', group: 'page', href: '/learn', keys: 'field guide explainers' },
  { id: 'tools', title: 'Tools', hint: 'Twelve utilities that run in your browser.', group: 'page', href: '/tools', keys: 'utilities' },
  { id: 'map', title: 'Map', hint: 'Every room on this site. The ones you have been in are inked.', group: 'page', href: '/map', keys: 'sitemap rooms visited explore progress forget me' },
  { id: 'cheatsheet', title: 'Cheat sheet', hint: 'One printable page: exit codes, signals, ports, status codes, the nines, cron, chmod.', group: 'page', href: '/cheatsheet', keys: 'print poster reference quick' },
  { id: 'resume', title: 'Resume', hint: 'One page, and a PDF.', group: 'page', href: '/resume', keys: 'cv pdf hire' },
  { id: 'tour', title: 'Show me around', hint: 'A one minute tour that drives itself: the model, the search, the games, the image, the map.', group: 'page', href: '/?tour=1', keys: 'tour guide demo walkthrough intro start here' },
  { id: 'drill', title: 'The drill', hint: 'A pager goes off. Five real steps across the site, against the clock. Your time is your MTTR.', group: 'page', href: '/drill', keys: 'drill incident on-call pager scavenger hunt mttr clock game' },
  { id: 'me', title: 'The image', hint: 'Me as a container image: twelve true layers, pulled from the rooms as you explore.', group: 'page', href: '/me', keys: 'about me sagar latest docker pull layers portrait photo who is' },
  { id: 'ask', title: 'Ask me anything', hint: 'Any question about my work, answered from the record on this site, with the source. No model.', group: 'page', href: '/ask', keys: 'ask question answer faq interview recruiter hire experience' },
  { id: 'status', title: 'Status', hint: 'This site has an SLO: availability over thirty days, the error budget, and the four DORA measures from the deploy log.', group: 'page', href: '/status', keys: 'status uptime slo sla error budget dora deploys availability nines incidents' },
  { id: 'trace', title: 'Your request, traced', hint: 'Which Fastly cache node served you this page, whether the origin was asked, how old your copy was, on a map, from the response headers in your browser.', group: 'page', href: '/trace', keys: 'trace edge cdn fastly cache hit miss pop headers request id latency where served from map' },
  { id: 'run', title: 'Run it', hint: 'This site ships as a container image on every deploy: docker run it, kubectl apply it, verify its provenance.', group: 'page', href: '/run', keys: 'run docker container image ghcr kubernetes k8s helm pull offline provenance attestation nginx' },
  { id: 'runbook', title: 'If this site is down', hint: 'The runbook: five live checks from your browser (DNS, the edge, the last deploy, the probe, GitHub) and what to do for each way it can fail.', group: 'page', href: '/runbook', keys: 'runbook outage down incident on-call checks dns edge deploy rollback what to do' },
  { id: 'machines', title: 'For machines', hint: 'Every machine-readable surface of the site with the exact curl, and a Try it button for each: search.json, resume.json, version.json, openapi.json, the probe log, the deploy log.', group: 'page', href: '/machines', keys: 'api machines curl json openapi endpoints feed sitemap llms.txt version' },
  { id: 'system', title: 'How this site runs', hint: 'The whole system in one live diagram: the edge, the deploys, the image, the probe, the grader, the incidents, GitHub itself, each with its real state.', group: 'page', href: '/system', keys: 'system architecture diagram map pipeline infrastructure how it works live nodes' },
  { id: 'verify', title: 'Is this the real site?', hint: 'The export carries a manifest of every file hash, GitHub attests it at deploy, and this page hashes what your browser received and compares, in your browser.', group: 'page', href: '/verify', keys: 'verify integrity attestation sigstore slsa provenance hash sha256 supply chain manifest rekor transparency' },
  { id: 'reports', title: 'The monthly review', hint: 'On the first of each month the system drafts a review of the month before: availability, incidents, deploys, quality, journeys. The decisions are added by hand.', group: 'page', href: '/reports', keys: 'reports monthly review slo review postmortem month summary retrospective' },
  { id: 'accessibility', title: 'Accessibility', hint: 'The target is WCAG 2.1 AA; every page is checked against it after every deploy, and the findings are listed here rather than claimed away.', group: 'page', href: '/accessibility', keys: 'accessibility a11y wcag statement screen reader keyboard contrast axe lighthouse' },
  { id: 'integrity', title: 'integrity.json', hint: 'The manifest: a SHA-256 and a size for every file the site serves, attested by the deploy workflow.', group: 'page', href: '/integrity.json', keys: 'integrity manifest hashes sha256 json attestation' },
  { id: 'security-txt', title: 'security.txt', hint: 'Where to report a security issue (RFC 9116).', group: 'page', href: '/.well-known/security.txt', keys: 'security contact report vulnerability well-known' },
  { id: 'openapi', title: 'openapi.json', hint: 'The machine-readable surfaces as an OpenAPI 3.1 document.', group: 'page', href: '/openapi.json', keys: 'openapi swagger api spec json' },
  { id: 'version', title: 'version.json', hint: 'Which commit this copy of the site is, and when it was built.', group: 'page', href: '/version.json', keys: 'version sha commit build json' },
  { id: 'k8s', title: 'k8s.yaml', hint: 'The Kubernetes manifest that runs this site: a Deployment and a Service, served by the site itself.', group: 'page', href: '/k8s.yaml', keys: 'kubernetes manifest deployment service yaml kubectl apply' },
  { id: 'resume-json', title: 'resume.json', hint: 'The resume in the JSON Resume schema, for machines.', group: 'page', href: '/resume.json', keys: 'resume json schema machine readable api' },
  { id: 'resume-txt', title: 'resume.txt', hint: 'The resume as plain text, for curl.', group: 'page', href: '/resume.txt', keys: 'resume text plain curl terminal' },
  { id: 'colophon', title: 'Colophon', hint: 'How this site is built and the honesty rules it follows.', group: 'page', href: '/colophon', keys: 'about site built stack privacy' },
  { id: 'terminal', title: 'sagar.sh', hint: 'A shell with real content behind it. Try help.', group: 'page', href: '/terminal', keys: 'terminal shell console cli' },
  { id: 'vim', title: 'Vim Dojo', hint: 'Ten levels of real Vim with a translator that narrates every keystroke.', group: 'page', href: '/vim', keys: 'vim trainer dojo keys' },
  { id: '3d', title: 'The 3D site', hint: 'The previous front door, in Three.js.', group: 'page', href: '/3d', keys: 'three.js scene old home' },
  { id: 'stamps', title: 'Stamps', hint: 'Everything there is to find on this site, and what you have found.', group: 'page', href: '/play/#stamps', keys: 'achievements discoveries progress badges' },
  { id: 'postmortem', title: 'The 19 minute outage', hint: 'A real postmortem: Redis KEYS in production, and what changed afterwards.', group: 'page', href: '/writing/redis-keys-outage', keys: 'postmortem incident redis keys outage writeup' },
  { id: 'feed', title: 'RSS feed', hint: 'The blog, as a feed.', group: 'page', href: '/feed.xml', keys: 'rss atom subscribe' },
];

// Exit codes worth their own row; the rest are one keystroke away in the tool.
const EXIT_CODES = [0, 1, 2, 126, 127, 128, 130, 134, 137, 139, 143, 255];

export async function GET() {
  const items: Item[] = [...PAGES];

  for (const g of GAMES) {
    items.push({ id: `play-${g.slug}`, title: g.title, hint: clip(g.blurb, 110), group: 'play', href: `/play/${g.slug}`, keys: `game play ${g.tags.join(' ')}` });
  }
  for (const t of TOOLS) {
    items.push({ id: `tool-${t.id}`, title: t.title, hint: clip(t.blurb, 110), group: 'tool', href: `/tools/${t.id}/`, keys: t.keys });
  }
  for (const p of LEARN) {
    items.push({ id: `learn-${p.slug}`, title: p.title, hint: clip(p.blurb, 110), group: 'learn', href: `/learn/${p.slug}`, keys: `learn ${p.kind}` });
  }
  for (const t of TERMS) {
    items.push({ id: `term-${t.slug}`, title: t.term, hint: clip(t.definition, 110), group: 'term', href: `/learn/glossary/#${t.slug}`, keys: t.tags.join(' ') });
  }
  FACTS.forEach((f, i) => {
    items.push({ id: `fact-${i}`, title: clip(f.fact, 88), hint: `Source: ${f.source}.`, group: 'fact', href: `/learn/#fact-${i}`, keys: f.tags.join(' ') });
  });
  for (const c of CODES) {
    items.push({ id: `code-${c.code}`, title: `${c.code} ${c.name}`, hint: clip(c.line, 110), group: 'code', href: '/play/status/#status-list', keys: `http status ${c.code}` });
  }
  for (const p of PORTS) {
    const label = p.end ? `${p.port} to ${p.end}` : String(p.port);
    items.push({ id: `port-${p.port}`, title: `${label}, ${p.name}`, hint: p.note ? clip(p.note, 110) : `${p.transport}.`, group: 'port', href: `/tools/ports/?port=${p.port}`, keys: `port ${p.transport} ${(p.also ?? []).join(' ')}` });
  }
  for (const n of EXIT_CODES) {
    const info = describeExit(n);
    const sig = n > 128 ? SIGNALS.find((s) => s.num === n - 128) : null;
    items.push({ id: `exit-${n}`, title: `Exit ${n}: ${info.title}`, hint: clip(info.meaning, 110), group: 'exit', href: `/tools/exit/?code=${n}`, keys: `exit code status ${sig ? `${sig.name} signal ${sig.num}` : ''}` });
  }
  for (const post of getAllBlogPosts()) {
    items.push({ id: `post-${post.slug}`, title: post.title, hint: clip(post.excerpt ?? '', 110), group: 'post', href: `/blog/${post.slug}`, keys: `${(post.tags ?? []).join(' ')} ${post.date}` });
  }

  return new Response(JSON.stringify({ built: new Date().toISOString().slice(0, 10), items }), {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  });
}

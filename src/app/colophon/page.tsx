import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from '@/components/Site/Link';
import { SITE_URL, breadcrumb } from '@/lib/seo';
import { PageShell, PageHeader, SectionTitle } from '@/components/Site/Page';
import styles from './colophon.module.css';

export const metadata: Metadata = {
  title: 'Colophon',
  description:
    "How Sagar Budhathoki's portfolio is built: Next.js 15 static export on GitHub Pages, a working model of his platform with real round trips to three AWS regions, a Three.js scene, an xterm.js terminal, no backend at all.",
  alternates: { canonical: '/colophon/' },
};

// Breadcrumb: Home -> Colophon. Additive; does not duplicate the Person node.
const BREADCRUMB_JSON_LD = breadcrumb([
  { name: 'Home', url: `${SITE_URL}/` },
  { name: 'Colophon', url: `${SITE_URL}/colophon/` },
]);

function A({ href, children }: { href: string; children: ReactNode }) {
  const external = href.startsWith('http');
  if (external) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={styles.link}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={styles.link}>
      {children}
    </Link>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id}>
      <SectionTitle id={id}>{title}</SectionTitle>
      <div className={styles.prose}>{children}</div>
    </section>
  );
}

// Everything below is checked against the repository, not remembered. If a
// paragraph stops being true, fix the paragraph or the code, not the reader.
export default function ColophonPage() {
  return (
    <PageShell>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(BREADCRUMB_JSON_LD) }}
      />

      <PageHeader
        title="Colophon"
        lede="How this site works under the hood. Short version: static files, one data file, and deliberate decisions about what runs where."
      />

      <Section id="hosting" title="Hosting">
        <p>
          Next.js 15 with the App Router and <code>output: &apos;export&apos;</code>. The build
          emits plain HTML, CSS and JS, and GitHub Pages serves it. There is no server runtime:
          nothing executes at request time, no SSR, no backend, no database. React 19, TypeScript,
          Tailwind CSS 4.
        </p>
        <p>
          The deploy is one GitHub Actions workflow: build the export, run the Playwright smoke
          tests against it on a desktop viewport and a Pixel 7 descriptor (the same files Pages
          will serve, not a dev server), and publish the <code>out/</code> folder. If the tests
          fail, nothing ships.
        </p>
      </Section>

      <Section id="home" title="The home page">
        <p>
          The front door is a working model of the platform I run: two application regions,
          Stockholm in production and Dublin on standby, plus a watcher region in Frankfurt where
          the pager lives. The controls break it the way the real thing is built to fail: kill a
          task, run <code>KEYS *</code> on Redis, fail the database writer, triple the traffic,
          lose a region. It is a model, not a simulator. Pure state plus a tick, minutes compressed
          into seconds, and a log that says what happened in plain sentences.
        </p>
        <p>
          The round trips are the one real number in it. Your browser measures the latency to each
          of the three AWS regions against the public, unauthenticated DynamoDB health endpoint
          (<code>dynamodb.&lt;region&gt;.amazonaws.com/ping</code>). One warm-up request pays for
          DNS and the TLS handshake and is thrown away, then the smallest of three samples is taken
          as the figure. The same trick the cloud ping pages use.
        </p>
        <p>
          Below it, the same regions on a map. The land is Natural Earth&apos;s 110m coastlines
          (public domain), flattened once by a one-off script into a single equirectangular SVG
          path and committed as data, so there is no map library. The day and night line is
          computed for the current minute from the sun&apos;s position. Where you are comes from
          your browser&apos;s IANA time zone and nothing else: no geolocation prompt, no IP lookup.
          A time zone places you to within a country or so, which is all the map claims.
        </p>
      </Section>

      <Section id="theme" title="Day and night">
        <p>
          The site is light by day and dark by night, by the sun where you are, with civil
          twilight (the sun six degrees below the horizon) as the threshold. A small inline script
          in the head makes a first guess from your local hour before the first paint so there is
          no flash, the sun calculation corrects it once the page knows roughly where you are, and
          it re-checks every five minutes. The toggle in the header overrides all of that; the
          choice is kept in localStorage, and the footer offers a way back to following the sun.
        </p>
      </Section>

      <Section id="type" title="Type">
        <p>
          One family carries the site: Archivo, through its variable width axis. Wide for the
          headline, normal for text, narrow for the map labels and the small keys in the left
          column. IBM Plex Mono is reserved for code, commands and measured values. Both are loaded
          through next/font, which fetches them at build time and serves them from this origin, so
          reading a page sends no request to Google.
        </p>
      </Section>

      <Section id="three-d" title="The 3D scene">
        <p>
          The previous front door now lives at <A href="/3d">/3d</A>: five React Three Fiber
          scenes (hero, avatar, journey, data center, skills hall) built on three.js with drei
          helpers and @react-three/postprocessing. A perf-tier hook classifies the device eagerly,
          before the first frame: narrow viewport plus coarse pointer reads as a phone, and
          hardwareConcurrency / deviceMemory hints demote constrained machines when the browser
          reports them.
        </p>
        <p>
          Low tier (phones): exactly one WebGL canvas mounted at a time, scenes unmount on
          navigation, device pixel ratio capped at 1, postprocessing (bloom, SMAA, the whole
          composer) skipped, particle counts cut, autorotate off. High tier: visited scenes stay
          mounted so switching back is instant, DPR up to 1.75, the full effect chain.
          prefers-reduced-motion is respected on both tiers, and a context guard rebuilds the
          canvas when iOS Safari evicts the WebGL context instead of leaving a black rectangle.
        </p>
      </Section>

      <Section id="terminal" title="The terminal">
        <p>
          <A href="/terminal">/terminal</A> is xterm.js wired to a real command registry: help,
          ls, cat, deploy, incident, uptime and the rest are plain functions that return
          ANSI-colored output. Output stays printable ASCII plus ANSI escapes, because fancy block
          glyphs fall out of the monospace font and garble banners. <code>ask</code> answers
          questions about my work from the career data with a deterministic matcher: no model, no
          network.
        </p>
      </Section>

      <Section id="vim" title="Vim">
        <p>
          Every page answers to vim keys, and <A href="/vim">/vim</A> is a trainer: ten levels of
          real Vim in the browser, with a translator that narrates each keystroke.
        </p>
        <ul className={styles.rows} data-cascade="">
          <li className={styles.row}>
            <span className={styles.key}>
              <kbd>j</kbd> <kbd>k</kbd>
            </span>
            <div>Scroll down and up. <kbd>d</kbd> and <kbd>u</kbd> move half a page.</div>
          </li>
          <li className={styles.row}>
            <span className={styles.key}>
              <kbd>gg</kbd> <kbd>G</kbd>
            </span>
            <div>Top and bottom of the page.</div>
          </li>
          <li className={styles.row}>
            <span className={styles.key}>
              <kbd>f</kbd>
            </span>
            <div>Link hints. Type the label to follow one.</div>
          </li>
          <li className={styles.row}>
            <span className={styles.key}>
              <kbd>:</kbd>
            </span>
            <div>
              A command line. <code>:blog</code>, <code>:work</code>, <code>:play</code>,{' '}
              <code>:tools</code>, <code>:vim</code>, <code>:terminal</code>, <code>:resume</code>,{' '}
              <code>:q</code>.
            </div>
          </li>
          <li className={styles.row}>
            <span className={styles.key}>
              <kbd>?</kbd>
            </span>
            <div>The help overlay, with everything above.</div>
          </li>
        </ul>
      </Section>

      <Section id="play" title="Play and tools">
        <p>
          <A href="/play">/play</A> is a small arcade for anyone who lands here, not only people
          hiring. Each game is a few hundred lines of plain React with its logic kept pure and
          separate from the drawing, so a round can be replayed in a test. The daily puzzles are
          seeded from the date in your own time zone, so everyone gets the same one and nothing
          is fetched to decide it. A challenge link carries the day and a score in the address,
          so a friend opens the exact same puzzle with your number to beat and no server ever
          hears about either of you. Scores stay in your browser&rsquo;s local storage. The drum
          machine synthesises every sound with the Web Audio API, so there are no samples to
          download, and Ping&rsquo;s last round reuses the round trips the home page already
          measured from your browser. Every game also teaches as it goes: the typing test explains each
          command once you have typed it, the pager game debriefs every alert, the bisect log reads
          as the git session you effectively ran, and the drum machine reads each row&rsquo;s cron
          line back in words. The hint on Rack lights comes from a solver over GF(2), the one on
          Untangle from the arrangement of straight runs the rack was cut from.
        </p>
        <p>
          <A href="/tools">/tools</A> holds the utilities I keep reaching for: a cron explainer,
          chmod, CIDR, timestamps, base64, a JWT decoder, exit codes, ports, a bytes converter,
          hashes and ids, a backoff calculator, and dig. All of them run on the page; nothing you
          paste is sent anywhere, with one exception that says so: dig sends the name you type to
          Cloudflare&rsquo;s and Google&rsquo;s resolvers over DNS over HTTPS, because there is no
          other way to ask.
        </p>
        <p>
          There are stamps to collect across the site, thirty at the last count, listed at the
          bottom of <A href="/play#stamps">/play</A>. Some are for playing well, some for doing
          something you were not supposed to. The terminal calls them achievements; it is the same
          list. They live in your browser&rsquo;s local storage and nowhere else, so I will never
          know which ones you found, which is a shame.
        </p>
      </Section>

      <Section id="learn" title="Learn">
        <p>
          <A href="/learn">/learn</A> is a field guide in five pages. The first one is timed from
          your own browser: the Navigation Timing numbers it recorded while loading the page,
          drawn as a waterfall, with the handshake arithmetic explained next to the real values.
          The latency ladder draws the round trips this site measured from you onto the same
          scale as a CPU cache hit. The nines page does the availability arithmetic in front of
          you. The glossary is plain data, rendered in full so every term has its own address.
          Every number on those pages names its source in a quiet line; the daily fact does the
          same, from a bank of a few dozen checked against primary sources.
        </p>
      </Section>

      <Section id="finding" title="One key, one map, one page">
        <p>
          Cmd K (Ctrl K elsewhere), or the search button in the header, opens a palette that
          finds anything on the site: pages, games, tools, every glossary term, every port and
          status code, the true things and the posts. The index behind it is one JSON file
          written at build time from the same registries the pages render from, fetched the
          first time the palette opens and never before, so no page pays for it. Typing 137
          gets you the exit code, 6379 the port, teapot the status, and a path like /play goes
          where it says.
        </p>
        <p>
          <A href="/map">/map</A> is a floor plan of every room here. The rooms you have been in
          are inked, from a list your own browser keeps; it also shows what this site remembers
          about you (a few dozen local storage keys at most) and has a button that forgets all
          of it. <A href="/cheatsheet">/cheatsheet</A> is one printable page of the numbers an
          operator looks up every week, built from the same data modules as the tools and the
          field guide so nothing on it was typed twice.
        </p>
      </Section>

      <Section id="data" title="Data">
        <p>
          Every career fact on the site lives in one file, <code>src/data/career.ts</code>:
          identity, war stories, projects, milestones, skills. The field notes on the home page,
          the 3D scenes, the <A href="/work">/work</A> page, the <A href="/resume">resume</A>, the
          terminal&apos;s <code>ask</code> command, and the{' '}
          <A href="/writing/redis-keys-outage">outage writeup</A> all render from it, so a fact
          never has to be maintained in two places.
        </p>
        <p>
          Posts under <A href="/blog">/blog</A> are Markdown files in the repository, rendered at
          build time with remark and rehype. Code blocks are highlighted by Shiki during the build,
          so no highlighter ships to the browser.
        </p>
      </Section>

      <Section id="privacy" title="Privacy and honest metrics">
        <p>
          No backend means nothing to log you into and nothing of yours to keep. The only
          analytics is GoatCounter, a privacy-light page counter: no cookies, no personal data. The
          other requests that leave a page carry nothing about you: the round-trip measurements to
          AWS on the home page, the deploy log, the probe log and the quality log from GitHub on the
          status page, GitHub&apos;s own status page there and in the runbook, the two public DNS
          resolvers behind the dig tool and the runbook, and one HEAD request for the page you are on
          when the trace asks the edge which node served you. Every number on the site is either measured in your browser
          (the round trips, the terminal&apos;s session uptime counting from your page load, the
          only honest uptime a static site has) or part of a model that says so.
        </p>
      </Section>

      <Section id="changelog" title="Changelog">
        <p>
          What changed and when, from the commit log, newest first. The small fixes between these
          rounds are in the history.
        </p>
        <ul className={styles.rows} data-cascade="">
          <li className={styles.row}>
            <span className={styles.key}>
              <time dateTime="2027-01-01">1 Jan 2027</time>
            </span>
            <div>
              Motion with meaning. On <A href="/trace">the trace</A> a packet travels your request&apos;s
              arc at the measured round trip; on <A href="/verify">verify</A> the digests resolve from
              noise as they are computed and the full check fills a bar by the megabyte; <A href="/system">the
              system</A> powers on node by node as each fact lands. On <A href="/status">status</A> the
              thirty-day strip can be scrubbed, with the tiles rolling back to the chosen day, the last
              deploy can be replayed sixty times faster from its real step timings, and the page can leave
              as an image. The home page says when a real browser last walked the site. The palette can run
              the runbook and copy the docker command.
            </div>
          </li>
          <li className={styles.row}>
            <span className={styles.key}>
              <time dateTime="2027-01-01">1 Jan 2027</time>
            </span>
            <div>
              The site reviews itself. On the first of each month it drafts the review every SRE team
              holds, from everything it recorded about the month before, and keeps it under{' '}
              <A href="/reports">reports</A>; the decisions are written by hand. The{' '}
              <A href="/accessibility">accessibility statement</A> shows what the grader found rather than
              what a statement usually claims. Dependencies update themselves weekly, as pull requests.
            </div>
          </li>
          <li className={styles.row}>
            <span className={styles.key}>
              <time dateTime="2027-01-01">1 Jan 2027</time>
            </span>
            <div>
              The site runs itself. Six real-browser journeys walk the live site every hour and after
              every deploy, and a failing one opens an incident, since a page can answer 200 and still not
              work. The error budget has teeth: when it is spent, the deploy workflow refuses a push to main.
              And when two probes in a row fail within an hour of a deploy, the probe rolls the site back to
              the previous commit on its own. All three are on <A href="/status">status</A> and explained
              in <A href="/runbook">the runbook</A>.
            </div>
          </li>
          <li className={styles.row}>
            <span className={styles.key}>
              <time dateTime="2026-12-31">31 Dec 2026</time>
            </span>
            <div>
              The site proves itself. The export now carries a manifest of every file&apos;s hash, the
              deploy workflow attests it the way it attests the image, and <A href="/verify">verify</A>{' '}
              hashes what your browser received and compares, in your browser, down to the entry in the
              public transparency log. <A href="/system">System</A> is the whole thing as one diagram with
              every light live. A bad quality grade now files its own issue, and there is a security.txt.
            </div>
          </li>
          <li className={styles.row}>
            <span className={styles.key}>
              <time dateTime="2026-12-31">31 Dec 2026</time>
            </span>
            <div>
              The site grades itself. After every deploy a second workflow runs Lighthouse and axe
              against the live site and keeps the scores, which <A href="/status">status</A> shows
              with the trend across deploys, next to what GitHub says about itself. <A href="/runbook">The
              runbook</A> is what the on-call does when this site is down, with the five checks
              runnable from your browser. <A href="/machines">For machines</A> lists everything here
              a program can read, with a curl for each and a Try it button, also as openapi.json, and
              the terminal has a real curl. The probe writes a badge next to its log.
            </div>
          </li>
          <li className={styles.row}>
            <span className={styles.key}>
              <time dateTime="2026-12-31">31 Dec 2026</time>
            </span>
            <div>
              The site ships itself. Every deploy also builds a container image of the export, for two
              architectures, with signed provenance; <A href="/run">run it</A> and the whole site comes up on
              your machine, or in a cluster from the manifest the site serves. The probe now files its own
              incidents: a failed check opens an issue with what it saw, the next passing check closes it
              with the duration, and the list is on <A href="/status">status</A>, which also shows a deploy
              step by step while it runs. <A href="/trace">The trace</A> follows your own request to the cache
              node that served it, on a map, from the headers in your browser.
            </div>
          </li>
          <li className={styles.row}>
            <span className={styles.key}>
              <time dateTime="2026-12-31">31 Dec 2026</time>
            </span>
            <div>
              This site has an SLO: <A href="/status">status</A> shows availability over thirty days,
              the error budget, and the four DORA measures, from a probe that runs on GitHub Actions
              every fifteen minutes and the deploy log, live. <A href="/ask">Ask</A> answers any
              question about my work from the record, with the source, on its own page and from the
              search palette. The work page shows the overlap between your working day and mine, and
              the resume is also served as JSON and plain text. The site shows itself around on
              request, and the map can share a card of your visit.
            </div>
          </li>
          <li className={styles.row}>
            <span className={styles.key}>
              <time dateTime="2026-12-30">30 Dec 2026</time>
            </span>
            <div>
              The drill, <A href="/drill">a pager goes off</A>: five real steps across the site
              against a clock, your time as your MTTR. The nav holds still while pages change, back
              runs in reverse, palette rows cascade, numbers roll, posts carry a reading line, game
              glyphs redraw under the pointer, and links draw their underline. The image can be
              shared as a card, and the home page remembers where you left off. Then the lights:
              taking the model down dims the whole page with a flicker, primary buttons lean toward
              the pointer, the drill clock is a split-flap board, layer digests resolve from noise,
              and the portrait tilts with its tiles at different depths. The postmortem replays
              its mechanism as you scroll: the scan, the queue, the pool filling, the 503, the
              timeouts.
            </div>
          </li>
          <li className={styles.row}>
            <span className={styles.key}>
              <time dateTime="2026-12-30">30 Dec 2026</time>
            </span>
            <div>
              The image: me as a container, <A href="/me">sagar:latest</A>, twelve true layers
              pulled one at a time from the rooms of this site, a halftone portrait that fills in
              as they land, each layer developing one tile of the photograph, and a docker run at
              the end. A warmer palette: bone paper, a vermilion accent, charcoal at night. The terminal pulls its own layer. Also the
              search palette grows out of its button, buttons ripple from the press, game boards
              draw in and ring on a win.
            </div>
          </li>
          <li className={styles.row}>
            <span className={styles.key}>
              <time dateTime="2026-12-30">30 Dec 2026</time>
            </span>
            <div>
              Queue, a tenth game about keeping a service under its SLO with workers that cost
              money and take time to warm up. Every tool has its own page. The terminal can dig,
              hash and mint ids for real. The play hub offers to install itself, and the site
              counts its own Core Web Vitals.
            </div>
          </li>
          <li className={styles.row}>
            <span className={styles.key}>
              <time dateTime="2026-12-29">29 Dec 2026</time>
            </span>
            <div>
              Offline support: the games, the tools and the field guide keep working without a
              network. dig in the browser, hashes and ids, and a backoff calculator join the tools.
              The handshake joins the field guide. Daily results can be shared as an image, the
              play hub shows your year, and the home page writes the postmortem for whatever you
              broke.
            </div>
          </li>
          <li className={styles.row}>
            <span className={styles.key}>
              <time dateTime="2026-12-29">29 Dec 2026</time>
            </span>
            <div>
              Page transitions on the View Transitions API, with titles and glyphs that travel
              between pages, a theme that spreads from the toggle, a cursor ring, paper grain, a
              sticky nav, surfaces in three tiers, and one short feedback animation per event in
              every game. Safari, iPhone and Firefox profiles added to the test suite.
            </div>
          </li>
          <li className={styles.row}>
            <span className={styles.key}>
              <time dateTime="2026-12-29">29 Dec 2026</time>
            </span>
            <div>
              Every game teaches as it plays: commands explain themselves, alerts get a debrief,
              the bisect log reads as a git session, the drum machine decodes its cron lines.
              Seven dailies, keys legends, challenge links, your numbers on the hub. Blog covers
              as WebP, contrast and heading fixes, the home page at 93 on a phone.
            </div>
          </li>
          <li className={styles.row}>
            <span className={styles.key}>
              <time dateTime="2026-12-29">29 Dec 2026</time>
            </span>
            <div>
              The redesign: Go on, break it. A working model of the platform on the home page,
              nine games under Play, the field guide under Learn, nine tools, a command palette,
              a map of every room and a printable cheat sheet. Paper and ink, day and night.
            </div>
          </li>
          <li className={styles.row}>
            <span className={styles.key}>
              <time dateTime="2026-07-27">27 Jul 2026</time>
            </span>
            <div>Vim everywhere: a writing section about it, the Vim Dojo trainer, and vim keys on every page.</div>
          </li>
          <li className={styles.row}>
            <span className={styles.key}>
              <time dateTime="2026-07-09">9 Jul 2026</time>
            </span>
            <div>Side projects on the work page.</div>
          </li>
          <li className={styles.row}>
            <span className={styles.key}>
              <time dateTime="2026-06-12">June 2026</time>
            </span>
            <div>
              The terminal learned to answer questions about the site, the resume was reconciled
              with the real one, the phone got a native command bar, and the 3D scene became the
              front door for a while.
            </div>
          </li>
        </ul>
      </Section>

      <Section id="source" title="Source">
        <p>
          The whole site, including this page, is open source:{' '}
          <A href="https://github.com/sbmagar13/brain-portfolio">github.com/sbmagar13/brain-portfolio</A>
          .
        </p>
      </Section>
    </PageShell>
  );
}

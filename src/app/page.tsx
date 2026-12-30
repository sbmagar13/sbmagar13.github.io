import type { Metadata } from 'next';
import Link from '@/components/Site/Link';
import { Words } from '@/components/Site/Page';
import { STORIES } from '@/data/career';
import { getAllBlogPosts } from '@/lib/blog';
import Atlas from '@/components/Atlas/Atlas';
import System from '@/components/System/System';
import Outage from '@/components/System/Outage';
import Peek from '@/components/Me/Peek';
import LastRoom from '@/components/Site/LastRoom';
import TourButton from '@/components/Site/TourButton';
import StatusLine from '@/components/Site/StatusLine';
import github from '@/data/github.json';
import SiteNav from '@/components/Site/SiteNav';
import SiteFooter from '@/components/Site/SiteFooter';
import styles from './home.module.css';

export const metadata: Metadata = {
  title: { absolute: 'Sagar Budhathoki | Senior DevOps / SRE engineer, Kathmandu' },
  description:
    'Sagar Budhathoki keeps a European multi-tenant SaaS running on AWS from Kathmandu, as its only platform engineer. His home page is a working model of that platform. Try to take it down.',
  alternates: { canonical: '/' },
};

// Field notes: four pieces of real production work. Bodies come straight
// from the career data so the same fact is never maintained twice.
const NOTES = [
  {
    year: '2024',
    title: 'The 19-minute outage',
    body: STORIES.aws.body,
    href: '/writing/redis-keys-outage',
    cta: 'Read the postmortem',
    strip: true,
  },
  {
    year: '2024',
    title: 'Disaster recovery where there was none',
    body: STORIES.aurora.body,
  },
  {
    year: 'ongoing',
    title: 'One API call provisions a tenant',
    body: STORIES.python.body,
  },
  {
    year: '2025',
    title: 'Monitoring that survives the region',
    body: STORIES.opentelemetry.body,
  },
];

const LAB = [
  {
    title: 'Play',
    href: '/play',
    body: 'Ten small games with an on-call flavour: guess the latency between two cities, untangle the cables behind a rack, survive a pager shift, program a drum machine in cron, turn a rack dark, type a runbook, bisect a bad commit, merge your way to a terabyte, name the status code, keep a queue under its SLO. Every one of them teaches something on the way. Dailies, streaks, and links to challenge a friend. All of it works on a phone.',
  },
  {
    title: 'The drill',
    href: '/drill',
    body: 'A pager goes off. Five steps across this site, each one a real thing you would do on call: take the page, check DNS, find the bad commit, read the real postmortem, write yours up. The clock runs from the moment you start, and your time is your MTTR.',
  },
  {
    title: 'Learn',
    href: '/learn',
    body: 'A field guide: what happened when this page loaded, measured in your browser; the latency ladder from a nanosecond to the Atlantic; what each nine of availability buys; the handshake before the first byte, drawn with your own round trip; and the words people say on call. One true thing a day, and a cheat sheet for the wall.',
  },
  {
    title: 'Tools',
    href: '/tools',
    body: 'Twelve utilities: a cron explainer, chmod, CIDR, timestamps, base64, a JWT decoder, exit codes, a port lookup, a bytes converter, dig over DNS over HTTPS, hashes and ids, and a backoff calculator. Nothing you paste leaves your browser, except the name you ask dig about. Press Cmd K anywhere to find any of it.',
  },
  {
    title: 'Vim Dojo',
    href: '/vim',
    body: 'Ten levels of real Vim in the browser, with a translator that narrates every keystroke. Beat par on all ten and you know more Vim than most people who use it daily.',
  },
  {
    title: 'sagar.sh',
    href: '/terminal',
    body: 'A shell with real content behind it. Try help, or type ask followed by a question: a deterministic answerer over my career data. No model, no network.',
  },
  {
    title: 'The data center',
    href: '/3d',
    body: 'The previous front door. A Three.js walk through eleven racks, one per project, with the journey, skills hall and avatar scenes.',
  },
];

const DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

function OutageStrip() {
  const ticks = Array.from({ length: 19 }, (_, i) => i);
  const step = 372 / 18;
  return (
    <figure
      className={styles.strip}
      aria-label="Nineteen minutes, from the first blocking Redis KEYS call to recovery"
    >
      <svg viewBox="0 0 380 28" className={styles.stripSvg} aria-hidden>
        <line x1="4" y1="14" x2="376" y2="14" className={styles.stripLine} />
        {ticks.map((i) => {
          const end = i === 0 || i === 18;
          const x = 4 + i * step;
          return (
            <line
              key={i}
              x1={x}
              x2={x}
              y1={end ? 5 : 9}
              y2={end ? 23 : 19}
              className={end ? styles.tickEnd : styles.tick}
            />
          );
        })}
      </svg>
      <figcaption className={styles.stripCaption}>
        <span>blocking KEYS calls</span>
        <span>19 minutes</span>
        <span>recovered</span>
      </figcaption>
    </figure>
  );
}

export default function HomePage() {
  const posts = [...getAllBlogPosts()]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 3);

  return (
    <div className={styles.page}>
      <SiteNav current="home" />

      <main className={styles.wrap}>
        <section className={styles.hero}>
          <h1 className={styles.h1}>
            <Words text="Go on. Break it." />
          </h1>
          <p className={styles.lede}>
            I&rsquo;m Sagar Budhathoki, senior DevOps / SRE engineer and the only platform engineer
            on a European SaaS, working from Kathmandu. This is a working model of that platform:
            production in Stockholm, a standby in Dublin, and a pager that lives in Frankfurt on
            purpose.
          </p>
          <LastRoom />
          <div className="hero-actions">
            <TourButton />
            <Link href="/ask" className="tour-start ask-start" data-magnet="">
              Ask me anything
            </Link>
          </div>
          <StatusLine probe={github.probe} lastDeploy={github.deploys.find((d) => d.ok) ?? null} />
        </section>

        <System />

        <Outage>
          <section className={styles.section} id="about" aria-labelledby="about-h">
            <h2 className={styles.h2} id="about-h">
              About
            </h2>
            <div className={styles.prose}>
              <p>
                Since 2023 I have been the only platform engineer on EventLogic, a Swedish
                multi-tenant event-management SaaS: ECS Fargate, Aurora PostgreSQL, ElastiCache and
                Amazon MQ in eu-north-1, disaster recovery in eu-west-1, and monitoring that lives
                in eu-central-1 on purpose, so it keeps paging when the primary region does not.
                The model above is that platform with the serial numbers filed off.
              </p>
              <p>
                Before that I ran Terraform and Kubernetes at Cloudyfox, and before that I built
                chatbots and video pipelines in a couple of AI/ML years. These days the side work is
                MCP agents that do real operations tasks. I&rsquo;m open to remote senior roles.
              </p>
            </div>
          </section>

          <section className={`${styles.section} ${styles.below}`} data-reveal="" id="image" aria-labelledby="image-h">
            <h2 className={styles.h2} id="image-h">
              The image
            </h2>
            <Peek />
          </section>

          <section className={`${styles.section} ${styles.below}`} data-reveal="" id="notes" aria-labelledby="notes-h">
            <h2 className={styles.h2} id="notes-h">
              Field notes
            </h2>
            <ol className={styles.notes} data-cascade="">
              {NOTES.map((n) => (
                <li key={n.title} className={styles.note}>
                  <span className={styles.noteYear}>{n.year}</span>
                  <div>
                    <h3 className={styles.noteTitle}>{n.title}</h3>
                    <p className={styles.noteBody}>{n.body}</p>
                    {n.strip ? <OutageStrip /> : null}
                    {n.href ? (
                      <Link href={n.href} className={styles.inlineLink}>
                        {n.cta}
                      </Link>
                    ) : null}
                  </div>
                </li>
              ))}
            </ol>
            <p className={styles.sectionFoot}>
              The rest, with dates and the full stack, is on the{' '}
              <Link href="/work" className={styles.inlineLink}>
                work page
              </Link>
              .
            </p>
          </section>

          <section className={`${styles.section} ${styles.below}`} data-reveal="" id="atlas" aria-labelledby="atlas-h">
            <h2 className={styles.h2} id="atlas-h">
              Where it runs, measured from you
            </h2>
            <p className={styles.sectionLede}>
              The same three regions on a map, with the day and night line for this minute and the
              round trips your browser measured. Your position comes from your clock&rsquo;s time
              zone and never leaves the page.
            </p>
            <Atlas />
          </section>

          <section className={`${styles.section} ${styles.below}`} data-reveal="" id="lab" aria-labelledby="lab-h">
            <h2 className={styles.h2} id="lab-h">
              Lab
            </h2>
            <p className={styles.sectionLede}>Things I built because the idea would not leave. Most of them are for you, not about me.</p>
            <ul className={styles.lab} data-cascade="">
              {LAB.map((l) => (
                <li key={l.title} className={styles.labItem}>
                  <Link href={l.href} className={styles.labTitle}>
                    {l.title}
                  </Link>
                  <p className={styles.labBody}>{l.body}</p>
                </li>
              ))}
            </ul>
          </section>

          <section className={`${styles.section} ${styles.below}`} data-reveal="" id="writing" aria-labelledby="writing-h">
            <h2 className={styles.h2} id="writing-h">
              Writing
            </h2>
            <ul className={styles.posts} data-cascade="">
              {posts.map((p) => (
                <li key={p.slug} className={styles.post}>
                  <span className={styles.postDate}>{DATE.format(new Date(p.date))}</span>
                  <div>
                    <Link href={`/blog/${p.slug}`} className={styles.postTitle}>
                      {p.title}
                    </Link>
                    <p className={styles.postExcerpt}>{p.excerpt}</p>
                  </div>
                </li>
              ))}
            </ul>
            <p className={styles.sectionFoot}>
              <Link href="/blog" className={styles.inlineLink}>
                All posts
              </Link>
              , or the{' '}
              <Link href="/feed.xml" className={styles.inlineLink}>
                feed
              </Link>
              .
            </p>
          </section>
        </Outage>
      </main>

      <SiteFooter />
    </div>
  );
}

import type { Metadata } from 'next';
import Link from '@/components/Site/Link';
import { PageShell, PageHeader } from '@/components/Site/Page';
import { LostPath, PageOwner } from '@/components/Fun/Lost';
import Fact from '@/components/Learn/Fact';

export const metadata: Metadata = {
  title: '404',
  description: 'No such file or directory.',
};

const LINK = 'text-ink underline underline-offset-[3px] decoration-rule hover:decoration-signal';

const WAYS_OUT = [
  { href: '/', label: 'Home' },
  { href: '/work', label: 'Work' },
  { href: '/blog', label: 'Writing' },
  { href: '/play', label: 'Play' },
  { href: '/tools', label: 'Tools' },
  { href: '/map', label: 'Map' },
];

// The incident report nobody asked for. Every line is true.
const REPORT = [
  ['Severity', 'Low. Nobody has been paged. There is a button for that below, if you insist.'],
  ['Impact', 'One visitor, mildly inconvenienced. You.'],
  ['Root cause', 'A link went stale, a finger slipped, or you are testing me. All three are fine.'],
  ['Remediation', 'One of the links below. The site is small; you will find it.'],
  ['Follow up', 'No postmortem will be written for this one.'],
];

// Server-component 404: a static export can't know which path was
// requested, so the shell line cats a stand-in filename until the browser
// fills in the real one. The "No such file or directory" text is asserted
// by the e2e smoke test.
export default function NotFound() {
  return (
    <PageShell>
      <PageHeader
        kicker={<LostPath />}
        title="Not found"
        lede="Nothing lives at this path. The page you wanted is either somewhere else, or it never existed, and it is hard to tell which from here."
      />

      <dl className="m-0 mb-10 grid max-w-[64ch] grid-cols-[7.5rem_1fr] gap-x-6 gap-y-2 text-[0.9375rem] leading-relaxed max-[480px]:grid-cols-1 max-[480px]:gap-y-0">
        {REPORT.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-ink-3 max-[480px]:mt-2">{k}</dt>
            <dd className="m-0 text-ink-2">{v}</dd>
          </div>
        ))}
      </dl>

      <ul className="m-0 flex list-none flex-wrap gap-x-6 gap-y-2 p-0 text-[1.0625rem]">
        {WAYS_OUT.map((w) => (
          <li key={w.href}>
            <Link href={w.href} className={LINK}>
              {w.label}
            </Link>
          </li>
        ))}
      </ul>

      <div className="mt-10">
        <PageOwner />
      </div>

      <div className="mt-12">
        <Fact title="While you are here, a true thing" />
      </div>

      <p className="mt-12 max-w-[60ch] text-[0.9375rem] leading-relaxed text-ink-3">
        This site speaks vim. Press{' '}
        <kbd className="rounded-[3px] border border-rule bg-land px-1.5 py-0.5 font-mono text-[0.8125rem] text-ink-2">
          ?
        </kbd>{' '}
        or type <code className="font-mono text-ink-2">:blog</code> to escape, or press{' '}
        <kbd className="rounded-[3px] border border-rule bg-land px-1.5 py-0.5 font-mono text-[0.8125rem] text-ink-2">
          ⌘K
        </kbd>{' '}
        (Ctrl K elsewhere) and type what you were after. Getting here earned you a stamp, which is more than most 404s give you.
      </p>
    </PageShell>
  );
}

import Link from '@/components/Site/Link';

const LINKS = [
  { href: '/work', label: '/work' },
  { href: '/blog', label: '/blog' },
  { href: '/vim', label: '/vim' },
  { href: '/colophon', label: '/colophon' },
  { href: '/terminal', label: '/terminal' },
];

// Shared top navigation for the server-rendered sub-pages (/blog, /vim),
// mirroring the pattern in /writing/redis-keys-outage.
export default function BlogNav({ active = '/blog' }: { active?: string }) {
  return (
    <header className="border-b border-slate-800/80">
      <nav className="mx-auto flex max-w-4xl flex-wrap items-baseline gap-x-5 gap-y-2 px-6 py-4 font-mono text-xs tracking-wide">
        <Link href="/" className="text-slate-100 transition-colors hover:text-cyan-300">
          sagar budhathoki
        </Link>
        <span aria-hidden className="text-slate-700">·</span>
        {LINKS.map(({ href, label }) => (
          <Link
            key={href}
            href={href}
            className={
              href === active
                ? 'text-cyan-300'
                : 'text-slate-400 transition-colors hover:text-cyan-300'
            }
          >
            {label}
          </Link>
        ))}
        <a
          href="/feed.xml"
          className="ml-auto text-slate-500 transition-colors hover:text-cyan-300"
          title="RSS feed"
        >
          rss
        </a>
      </nav>
    </header>
  );
}

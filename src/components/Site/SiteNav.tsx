import type { CSSProperties } from 'react';
import Link from '@/components/Site/Link';
import { ThemeToggle } from './ThemeToggle';
import PaletteButton from '@/components/Palette/PaletteButton';
import NavScroll from './NavScroll';
import styles from './site.module.css';

const BRAND = 'Sagar Budhathoki';

export type NavKey = 'home' | 'work' | 'writing' | 'play' | 'learn' | 'lab' | 'resume';

const LINKS: { key: NavKey; href: string; label: string }[] = [
  { key: 'work', href: '/work', label: 'Work' },
  { key: 'writing', href: '/blog', label: 'Writing' },
  { key: 'play', href: '/play', label: 'Play' },
  { key: 'learn', href: '/learn', label: 'Learn' },
  { key: 'resume', href: '/resume', label: 'Resume' },
];

export default function SiteNav({ current }: { current?: NavKey }) {
  return (
    <header className={`${styles.nav} site-nav`}>
      <NavScroll />
      <div className={styles.navInner}>
        <Link
          href="/"
          className={styles.brand}
          aria-label={BRAND}
          aria-current={current === 'home' ? 'page' : undefined}
          style={current === 'home' ? { viewTransitionName: 'nav-current' } : undefined}
        >
          {/* The letters are decoration for the lift; the label above is the name. */}
          <span aria-hidden="true">
            {BRAND.split('').map((ch, i) =>
              ch === ' ' ? (
                ' '
              ) : (
                <span key={i} className={styles.brandLetter} style={{ '--i': i } as CSSProperties}>
                  {ch}
                </span>
              ),
            )}
          </span>
        </Link>
        <nav aria-label="Site" className={styles.links}>
          {LINKS.map((l) => (
            <Link
              key={l.key}
              href={l.href}
              className={styles.link}
              aria-current={current === l.key ? 'page' : undefined}
              style={current === l.key ? { viewTransitionName: 'nav-current' } : undefined}
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <PaletteButton />
        <ThemeToggle />
      </div>
    </header>
  );
}

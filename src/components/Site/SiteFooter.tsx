import Link from '@/components/Site/Link';
import { IDENTITY } from '@/data/career';
import { FollowSun } from './ThemeToggle';
import FooterStatus from '@/components/Fun/FooterStatus';
import styles from './site.module.css';

export default function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <div className={styles.footerInner}>
        <ul className={styles.footerLinks}>
          <li>
            <a href={`mailto:${IDENTITY.email}`} className={styles.link}>
              {IDENTITY.email}
            </a>
          </li>
          <li>
            <a href={IDENTITY.links.github} className={styles.link} rel="me noopener noreferrer" target="_blank">
              GitHub
            </a>
          </li>
          <li>
            <a href={IDENTITY.links.linkedin} className={styles.link} rel="me noopener noreferrer" target="_blank">
              LinkedIn
            </a>
          </li>
          <li>
            <a href="/resume.pdf" className={styles.link}>
              Resume as PDF
            </a>
          </li>
          <li>
            <Link href="/play" className={styles.link}>
              Play
            </Link>
          </li>
          <li>
            <Link href="/tools" className={styles.link}>
              Tools
            </Link>
          </li>
          <li>
            <Link href="/learn" className={styles.link}>
              Learn
            </Link>
          </li>
          <li>
            <Link href="/cheatsheet" className={styles.link}>
              Cheat sheet
            </Link>
          </li>
          <li>
            <Link href="/map" className={styles.link}>
              Map
            </Link>
          </li>
          <li>
            <Link href="/accessibility" className={styles.link}>
              Accessibility
            </Link>
          </li>
          <li>
            <Link href="/colophon" className={styles.link}>
              Colophon
            </Link>
          </li>
        </ul>
        <p className={styles.footerNote}>
          <FollowSun />
          <FooterStatus />
        </p>
      </div>
    </footer>
  );
}

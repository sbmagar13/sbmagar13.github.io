// A greeting for people who open the developer console, and a few functions
// to call from it. Installed once per page load. Nothing here phones home.

import { DISCOVERY_LIST, discoveryProgress, getUnlocked, unlockDiscovery } from '@/lib/discoveries';

declare global {
  interface Window {
    help?: () => string;
    hire?: () => string;
    uptime?: () => string;
    stamps?: () => string;
    __sbConsole?: boolean;
  }
}

const MONO = 'font: 12px/1.6 ui-monospace, SFMono-Regular, Menlo, monospace;';
const SIGNAL = `${MONO} color: #b5276e; font-weight: 600;`;
const INK = `${MONO} color: inherit;`;
const QUIET = `${MONO} color: #808c86;`;

export function installConsole(): void {
  if (typeof window === 'undefined' || window.__sbConsole) return;
  window.__sbConsole = true;

  window.help = () => {
    unlockDiscovery('console');
    console.log(
      '%chelp()%c      this\n' +
        '%chire()%c      how to reach Sagar, for remote senior roles\n' +
        '%cuptime()%c    how long this tab has been open, the only honest uptime here\n' +
        '%cstamps()%c    what you have found on this site so far\n\n' +
        '%cElsewhere: /play has ten games, /learn is a field guide with your own page load timed, /tools has twelve utilities, /cheatsheet is one printable page of the numbers, /map inks the rooms you have been in, /terminal has a shell with a chaos monkey in it, every page answers to vim keys (press ?), and Cmd K or Ctrl K finds anything.\n' +
        'Kathmandu is UTC+5:45. Yes, 45. Every cron job here knows it.',
      SIGNAL, INK, SIGNAL, INK, SIGNAL, INK, SIGNAL, INK, QUIET,
    );
    return 'There. You have a stamp for this now.';
  };

  window.hire = () => {
    console.log('%csagar@sagarbudhathoki.com%c  Senior DevOps / SRE, remote, from Kathmandu. The resume is at /resume and the honest version is at /work.', SIGNAL, INK);
    return 'mailto:sagar@sagarbudhathoki.com';
  };

  window.uptime = () => {
    const s = Math.floor(performance.now() / 1000);
    const m = Math.floor(s / 60);
    const txt = m > 0 ? `${m} m ${s % 60} s` : `${s} s`;
    return `${txt} since you loaded this page. No servers were involved, so nothing else is up.`;
  };

  window.stamps = () => {
    const found = new Set(getUnlocked());
    const { found: n, total } = discoveryProgress();
    const rows = DISCOVERY_LIST.map((d) => `${found.has(d.id) ? '[x]' : '[ ]'} ${d.title}${found.has(d.id) ? '' : `  (${d.hint})`}`);
    console.log(rows.join('\n'));
    return n === total ? `All ${total}. Go outside.` : `${n} of ${total}. The rest are on /play, at the bottom.`;
  };

  console.log(
    '%cYou opened the console. Of course you did.\n%cType %chelp()%c for the tour. Nothing on this site phones home; the Network tab will confirm it, which is probably where you were headed anyway.',
    SIGNAL, INK, SIGNAL, INK,
  );
}

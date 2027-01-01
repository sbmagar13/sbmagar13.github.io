// The error budget policy, enforced. Runs at the start of every deploy from
// main (.github/workflows/deploy.yml): reads the probe log from the status
// branch, works out how much of the thirty-day error budget is left, and
// refuses to ship when it is spent, unless the commit subject carries
// [budget] (the override, for a fix that should go out anyway). A rollback
// never goes through this gate. The point is the one every SRE book makes
// and few sites act on: when the budget is gone, reliability work comes
// before features, and the pipeline is where that is decided.
//
// Usage: node scripts/budget-gate.mjs
// Env:   REPO (owner/name), COMMIT_MESSAGE (else git log -1), GITHUB_TOKEN
//        (to read the log without the raw cache), BUDGET_DRY_RUN=1 (report,
//        never fail), BUDGET_FAKE_FAILED=<n> (pretend n probes failed)

import { execSync } from 'node:child_process';

const REPO = process.env.REPO || 'sbmagar13/sbmagar13.github.io';
const TOKEN = process.env.GITHUB_TOKEN || '';
const SLO = 0.999;
const WINDOW_DAYS = 30;
const BUDGET_MIN = WINDOW_DAYS * 24 * 60 * (1 - SLO);
const OVERRIDE = '[budget]';

function message() {
  if (process.env.COMMIT_MESSAGE) return process.env.COMMIT_MESSAGE;
  try {
    return execSync('git log -1 --pretty=%B', { stdio: ['ignore', 'pipe', 'ignore'] }).toString();
  } catch {
    return '';
  }
}

async function probeLog() {
  const headers = { 'User-Agent': 'sagarbudhathoki-budget-gate' };
  if (TOKEN) {
    try {
      const res = await fetch(`https://api.github.com/repos/${REPO}/contents/probes.json?ref=status`, {
        headers: { ...headers, Authorization: `Bearer ${TOKEN}`, Accept: 'application/vnd.github.raw+json' },
      });
      if (res.status === 404) return null;
      if (res.ok) return await res.json();
    } catch {
      // fall through to raw
    }
  }
  try {
    const res = await fetch(`https://raw.githubusercontent.com/${REPO}/status/probes.json?t=${Date.now()}`, { headers });
    if (res.status === 404) return null;
    if (res.ok) return await res.json();
  } catch {
    // no log
  }
  return null;
}

const log = await probeLog();
const now = Date.now() / 1000;
const pts = Array.isArray(log?.points) ? log.points.filter((p) => p[0] >= now - WINDOW_DAYS * 86400) : [];
const interval = typeof log?.interval === 'number' ? log.interval : 900;
// BUDGET_FAKE_FAILED=<n> pretends n probes failed, to exercise the refusal.
const failed = process.env.BUDGET_FAKE_FAILED ? Number(process.env.BUDGET_FAKE_FAILED) : pts.filter((p) => p[1] !== 200).length;
const burned = (failed * interval) / 60;
const left = Math.max(0, BUDGET_MIN - burned);
// The override has to be in the subject line, so a commit body that merely
// talks about the policy does not lift it.
const override = message().split('\n')[0].includes(OVERRIDE);

console.log(
  `[budget] ${pts.length} probes in the window, ${failed} failed, ${burned.toFixed(1)} of ${BUDGET_MIN.toFixed(1)} min burned, ${left.toFixed(1)} min left${override ? ` (override ${OVERRIDE} present)` : ''}`,
);

if (!pts.length) {
  console.log('[budget] no probe log to judge by; shipping');
} else if (left > 0) {
  console.log(`::notice title=Error budget::${left.toFixed(1)} of ${BUDGET_MIN.toFixed(1)} minutes left in the thirty-day window; shipping.`);
} else if (override) {
  console.log(`::warning title=Error budget spent::The budget is spent and the commit says ${OVERRIDE}; shipping under the override.`);
} else if (process.env.BUDGET_DRY_RUN === '1') {
  console.log('::warning title=Error budget spent::Dry run; this deploy would have been refused.');
} else {
  console.log(
    `::error title=Error budget spent::The thirty-day error budget is spent (${burned.toFixed(1)} of ${BUDGET_MIN.toFixed(1)} minutes). The policy freezes features until the window recovers. To ship anyway, put ${OVERRIDE} in the commit message. Rollbacks are never gated.`,
  );
  process.exit(1);
}

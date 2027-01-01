import { test, expect, type APIRequestContext, type Page, type Route } from '@playwright/test';
import { createHash } from 'node:crypto';
import { decodeStatement, pickFiles, summarize, type FileCheck } from '../src/lib/verify';

// /verify: the page hashes what the browser received and compares it with
// the manifest, and the manifest with the attestation. The static server
// behind these tests has no manifest and no bundle (the deploy writes
// those), so every test builds its own from the files the server does
// have, hashes them in Node the way the deploy would, and routes the two
// paths to the result. The public log is routed to a fixture too, so the
// tests are about the comparison and the page, not about the network.

const sha256 = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');

const json = (body: string, status = 200) => (r: Route) => r.fulfill({ status, contentType: 'application/json', body });

async function bytes(request: APIRequestContext, path: string): Promise<Buffer> {
  const res = await request.get(path);
  expect(res.ok(), `${path} answers`).toBe(true);
  return res.body();
}

interface Fixture {
  manifest: string;
  bundle: string;
  digest: string;
  sha: string;
}

// The manifest holds this page (the server answers /verify/ for its
// index.html), the search index and version.json; the subject digest of the
// statement is the hash of the manifest text unless a test says otherwise.
async function fixtures(request: APIRequestContext, opts: { breakSearch?: boolean; subject?: string } = {}): Promise<Fixture> {
  const [verify, search, version] = await Promise.all([bytes(request, '/verify/'), bytes(request, '/search.json'), bytes(request, '/version.json')]);
  const sha = (JSON.parse(version.toString()) as { sha?: string }).sha ?? '0'.repeat(40);
  const files: Record<string, [string, number]> = {
    '/verify/index.html': [sha256(verify), verify.length],
    '/search.json': [opts.breakSearch ? 'ab'.repeat(32) : sha256(search), search.length],
    '/version.json': [sha256(version), version.length],
  };
  const manifest = `${JSON.stringify({
    v: 1,
    sha,
    ref: 'refs/heads/main',
    builtAt: '2026-12-31T04:20:00.000Z',
    count: 3,
    bytes: verify.length + search.length + version.length,
    files,
  })}\n`;
  const digest = opts.subject ?? sha256(manifest);
  const statement = {
    _type: 'https://in-toto.io/Statement/v1',
    subject: [{ name: 'integrity.json', digest: { sha256: digest } }],
    predicateType: 'https://slsa.dev/provenance/v1',
    predicate: {
      buildDefinition: {
        buildType: 'https://actions.github.io/buildtypes/workflow/v1',
        externalParameters: {
          workflow: { ref: 'refs/heads/main', repository: 'https://github.com/sbmagar13/sbmagar13.github.io', path: '.github/workflows/deploy.yml' },
        },
        resolvedDependencies: [{ uri: 'git+https://github.com/sbmagar13/sbmagar13.github.io@refs/heads/main', digest: { gitCommit: sha } }],
      },
      runDetails: {
        builder: { id: 'https://github.com/sbmagar13/sbmagar13.github.io/.github/workflows/deploy.yml@refs/heads/main' },
        metadata: { invocationId: 'https://github.com/sbmagar13/sbmagar13.github.io/actions/runs/52889995764/attempts/1' },
      },
    },
  };
  const bundle = JSON.stringify({
    mediaType: 'application/vnd.dev.sigstore.bundle.v0.3+json',
    verificationMaterial: {
      tlogEntries: [{ logIndex: '123', integratedTime: '1798686048', logId: { keyId: 'wNI9atQGlz+VWfO6LRygH4QUfY/8W4RFwiT5i5WRgB0=' } }],
      certificate: { rawBytes: 'MIIC' },
    },
    dsseEnvelope: {
      payload: Buffer.from(JSON.stringify(statement)).toString('base64'),
      payloadType: 'application/vnd.in-toto+json',
      signatures: [{ sig: 'MEUC' }],
    },
  });
  return { manifest, bundle, digest, sha };
}

const REKOR = JSON.stringify({ '24296fb24b8ad77a': { logIndex: 123, integratedTime: 1798686048, logID: 'c0d2', body: 'e30=' } });

async function serve(page: Page, f: Fixture, opts: { bundle?: boolean; rekor?: boolean } = {}) {
  await page.route('**/integrity.json', json(f.manifest));
  await page.route('**/integrity.sigstore.json', opts.bundle === false ? json('not found', 404) : json(f.bundle));
  await page.route('https://rekor.sigstore.dev/**', opts.rekor === false ? (r) => r.abort() : json(REKOR));
}

const SHORT = (sha: string) => sha.slice(0, 7);

test.describe('verify', () => {
  test.use({ serviceWorkers: 'block' });

  test('everything consistent: ok, with the provenance, the log entry and the files', async ({ page, request }) => {
    const f = await fixtures(request);
    await serve(page, f);
    await page.goto('/verify/');
    await expect(page.getByRole('heading', { level: 1, name: /Is this the real site/ })).toBeVisible();
    const state = page.getByTestId('verify-state');
    await expect(state).toHaveAttribute('data-state', 'ok');
    await expect(state).toContainText('match the manifest');
    await expect(state).toContainText(SHORT(f.sha));

    const manifest = page.getByTestId('verify-manifest');
    await expect(manifest).toHaveAttribute('data-state', 'ok');
    await expect(manifest).toContainText('3 files');
    await expect(manifest).toContainText(f.digest);

    const attestation = page.getByTestId('verify-attestation');
    await expect(attestation).toHaveAttribute('data-state', 'ok');
    await expect(attestation).toContainText('.github/workflows/deploy.yml');
    await expect(attestation).toContainText('sbmagar13/sbmagar13.github.io');
    await expect(attestation.getByRole('link', { name: SHORT(f.sha) })).toHaveAttribute(
      'href',
      `https://github.com/sbmagar13/sbmagar13.github.io/commit/${f.sha}`,
    );
    await expect(attestation).toContainText('123, integrated 31 Dec 2026, 03:00:48 UTC');

    const rekor = page.getByTestId('verify-rekor');
    await expect(rekor).toHaveAttribute('data-state', 'ok');
    await expect(rekor).toContainText('Entry 123 is in the public log');
    await expect(rekor.getByRole('link')).toHaveAttribute('href', 'https://search.sigstore.dev/?logIndex=123');

    const files = page.getByTestId('verify-files');
    const search = files.getByTestId('verify-file').filter({ hasText: '/search.json' });
    await expect(search).toHaveAttribute('data-match', 'yes');
    await expect(files.getByTestId('verify-file').filter({ hasText: '/version.json' })).toHaveAttribute('data-match', 'yes');
    await expect(files.getByTestId('verify-file').filter({ hasText: '/verify/index.html' })).toHaveAttribute('data-match', 'yes');
    // The scripts this page loaded are not in the three-file manifest, and the rows say so.
    await expect(files.getByTestId('verify-file').filter({ hasText: '/_next/static/' }).first()).toHaveAttribute('data-match', 'absent');
    await expect(page.getByTestId('verify-files-summary')).toContainText('3 of 3 files match the manifest');
    await expect(page.getByTestId('verify-version')).toHaveAttribute('data-state', 'same');
    await expect(page.getByTestId('verify-version')).toContainText('the same one the manifest describes');
  });

  test('one hash wrong in the manifest: that row differs and the state is mismatch', async ({ page, request }) => {
    const f = await fixtures(request, { breakSearch: true });
    await serve(page, f);
    await page.goto('/verify/');
    const state = page.getByTestId('verify-state');
    await expect(state).toHaveAttribute('data-state', 'mismatch');
    await expect(state).toContainText('1 of 3 files you received differs');
    const search = page.getByTestId('verify-files').getByTestId('verify-file').filter({ hasText: '/search.json' });
    await expect(search).toHaveAttribute('data-match', 'no');
    await expect(search).toContainText('differs');
    await expect(page.getByTestId('verify-files-summary')).toContainText('2 of 3 match; /search.json differs');
    await expect(page.getByTestId('verify-attestation')).toHaveAttribute('data-state', 'ok');
  });

  test('the subject digest is not the manifest: mismatch, with both digests shown', async ({ page, request }) => {
    const other = 'cd'.repeat(32);
    const f = await fixtures(request, { subject: other });
    await serve(page, f);
    await page.goto('/verify/');
    const state = page.getByTestId('verify-state');
    await expect(state).toHaveAttribute('data-state', 'mismatch');
    await expect(state).toContainText('not the one GitHub attested');
    const attestation = page.getByTestId('verify-attestation');
    await expect(attestation).toHaveAttribute('data-state', 'mismatch');
    await expect(attestation).toContainText(other);
    await expect(attestation).toContainText(sha256(f.manifest));
    await expect(attestation).toContainText('deploy may be in flight');
    await expect(page.getByTestId('verify-files-summary')).toContainText('3 of 3 files match the manifest');
  });

  test('no manifest: the page says so and stops', async ({ page }) => {
    await page.route('**/integrity.json', json('not found', 404));
    await page.route('**/integrity.sigstore.json', json('not found', 404));
    await page.goto('/verify/');
    const state = page.getByTestId('verify-state');
    await expect(state).toHaveAttribute('data-state', 'no-manifest');
    await expect(state).toContainText(
      'This copy has no manifest; the export writes one at deploy time, so a local build or a dev server has nothing to verify.',
    );
    await expect(page.getByTestId('verify-manifest')).toHaveAttribute('data-state', 'missing');
    await expect(page.getByTestId('verify-attestation')).toHaveAttribute('data-state', 'pending');
    await expect(page.getByTestId('verify-all')).toBeDisabled();
  });

  test('no bundle: the files are still checked and the state says so', async ({ page, request }) => {
    const f = await fixtures(request);
    await serve(page, f, { bundle: false });
    await page.goto('/verify/');
    const state = page.getByTestId('verify-state');
    await expect(state).toHaveAttribute('data-state', 'no-bundle');
    await expect(state).toContainText('no attestation is attached');
    await expect(page.getByTestId('verify-attestation')).toHaveAttribute('data-state', 'missing');
    await expect(page.getByTestId('verify-attestation')).toContainText('has not attached its attestation');
    await expect(page.getByTestId('verify-rekor')).toHaveAttribute('data-state', 'none');
    await expect(page.getByTestId('verify-files').getByTestId('verify-file').filter({ hasText: '/search.json' })).toHaveAttribute('data-match', 'yes');
    await expect(page.getByTestId('verify-files-summary')).toContainText('3 of 3 files match the manifest');
  });

  test('the public log unreachable: the row could not check, the site is still ok', async ({ page, request }) => {
    const f = await fixtures(request);
    await serve(page, f, { rekor: false });
    await page.goto('/verify/');
    await expect(page.getByTestId('verify-state')).toHaveAttribute('data-state', 'ok');
    const rekor = page.getByTestId('verify-rekor');
    await expect(rekor).toHaveAttribute('data-state', 'skip');
    await expect(rekor).toContainText('could not be reached from here just now');
  });

  test('Check every file runs over the manifest and reports', async ({ page, request }) => {
    const f = await fixtures(request);
    await serve(page, f);
    await page.goto('/verify/');
    await expect(page.getByTestId('verify-state')).toHaveAttribute('data-state', 'ok');
    const button = page.getByTestId('verify-all');
    await expect(button).toBeEnabled();
    await expect(page.getByText(/This fetches all 3 files in the manifest, about \d+\.\d MB/)).toBeVisible();
    const bar = page.getByTestId('verify-progress-bar');
    await expect(bar).toHaveAttribute('style', /scaleX\(0\)/);
    await button.click();
    const progress = page.getByTestId('verify-progress');
    await expect(progress).toContainText('3 of 3');
    await expect(progress).toContainText('3 of 3 files match the manifest');
    await expect(progress).toHaveAttribute('data-state', 'done');
    await expect(bar).toHaveAttribute('style', /scaleX\(1\)/);
    await expect(page.getByTestId('verify-state')).toHaveAttribute('data-state', 'ok');
    await expect(button).toHaveText('Check again');
  });

  test('mobile: the page has no horizontal scroll', async ({ page, request, isMobile }) => {
    test.skip(!isMobile, 'the mobile project only');
    const f = await fixtures(request);
    await serve(page, f);
    await page.goto('/verify/');
    await expect(page.getByTestId('verify-state')).toHaveAttribute('data-state', 'ok');
    const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(fits).toBe(true);
  });
});

test.describe('decodeStatement', () => {
  const statement = {
    _type: 'https://in-toto.io/Statement/v1',
    subject: [{ name: 'integrity.json', digest: { sha256: 'AB'.repeat(32) } }],
    predicateType: 'https://slsa.dev/provenance/v1',
    predicate: { runDetails: { builder: { id: 'builder' } } },
  };
  const bundle = (payload: string, payloadType = 'application/vnd.in-toto+json') => ({ dsseEnvelope: { payload, payloadType, signatures: [] } });

  test('reads the subject and the predicate out of the base64 payload', () => {
    const s = decodeStatement(bundle(Buffer.from(JSON.stringify(statement)).toString('base64')));
    expect(s.subject[0].name).toBe('integrity.json');
    // Digests are lower-cased on the way in, so a comparison with crypto.subtle's hex is plain.
    expect(s.subject[0].digest.sha256).toBe('ab'.repeat(32));
    expect(s.predicate.runDetails?.builder?.id).toBe('builder');
  });

  test('refuses what is not a statement', () => {
    expect(() => decodeStatement({})).toThrow('no DSSE payload');
    expect(() => decodeStatement(bundle('!!!!'))).toThrow('not base64 JSON');
    expect(() => decodeStatement(bundle(Buffer.from('{"_type":"x"}').toString('base64')))).toThrow('not an in-toto statement');
    expect(() => decodeStatement(bundle(Buffer.from(JSON.stringify({ ...statement, subject: [] })).toString('base64')))).toThrow('no subject');
    expect(() => decodeStatement(bundle('e30=', 'text/plain'))).toThrow('not an in-toto statement');
  });
});

test.describe('pickFiles', () => {
  test('own page first, known statics before unknown, then the two extras, no duplicates or queries', () => {
    const manifest = ['/verify/index.html', '/_next/static/chunks/b.js', '/_next/static/css/a.css', '/search.json', '/version.json'];
    const loaded = [
      '/_next/static/chunks/z.js?v=1',
      '/_next/static/css/a.css',
      '/_next/static/chunks/b.js',
      '/_next/static/chunks/b.js',
      '/_next/static/chunks/app/learn/%5Bslug%5D/page.js',
      '/_next/static/chunks/app/learn/[slug]/page.js',
      '/favicon.ico',
      '/og/verify.png',
    ];
    expect(pickFiles(manifest, loaded, '/verify/index.html')).toEqual([
      '/verify/index.html',
      '/_next/static/chunks/b.js',
      '/_next/static/css/a.css',
      '/_next/static/chunks/app/learn/[slug]/page.js',
      '/_next/static/chunks/z.js',
      '/search.json',
      '/version.json',
    ]);
  });

  test('is the same list in any input order', () => {
    const manifest = ['/_next/static/a.js', '/_next/static/b.js'];
    const one = pickFiles(manifest, ['/_next/static/b.js', '/_next/static/a.js'], '/verify/index.html');
    const two = pickFiles(manifest, ['/_next/static/a.js', '/_next/static/b.js'], '/verify/index.html');
    expect(one).toEqual(two);
    expect(pickFiles([], [], '/verify/index.html')).toEqual(['/verify/index.html', '/search.json', '/version.json']);
  });
});

test.describe('summarize', () => {
  const c = (path: string, match: FileCheck['match']): FileCheck => ({ path, expected: null, actual: null, bytes: null, match });

  test('all matching, one differing, and the absent ones named', () => {
    expect(summarize([c('/a', 'yes'), c('/b', 'yes')])).toBe('2 of 2 files match the manifest.');
    expect(summarize([c('/a', 'yes')])).toBe('1 of 1 file matches the manifest.');
    expect(summarize([c('/a', 'yes'), c('/x', 'no'), c('/b', 'yes')])).toBe('2 of 3 match; /x differs.');
    expect(summarize([c('/a', 'yes'), c('/q', 'absent')])).toBe('1 of 1 file matches the manifest; /q is not in the manifest.');
    expect(summarize([c('/a', 'no'), c('/b', 'no'), c('/c', 'error')])).toBe('0 of 3 match; /a and /b differ; /c could not be fetched.');
  });

  test('pending rows make a progress line, and nothing to compare says so', () => {
    expect(summarize([c('/a', 'yes'), c('/b', 'pending')])).toBe('Checking, 1 of 2.');
    expect(summarize([])).toBe('Nothing to compare.');
    expect(summarize([c('/q', 'absent')])).toBe('Nothing to compare: /q is not in the manifest.');
  });
});

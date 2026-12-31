// The manifest behind /verify: one SHA-256 per file the site serves, written
// into the export itself as integrity.json, right before the deploy. The
// deploy workflow then attests that file with actions/attest-build-provenance
// and copies the Sigstore bundle next to it as integrity.sigstore.json, so a
// browser can fetch the manifest, hash the pages and scripts it received, and
// compare; the bundle names the workflow, the repository and the commit that
// produced the manifest, and the entry in the public transparency log.
//
// Usage: node scripts/integrity.mjs <out-dir>
// Env:   GITHUB_SHA, GITHUB_REF (recorded when present)
//
// Left out of the manifest: dotfiles (.nojekyll is not served), CNAME, the
// manifest itself and its bundle.

import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';

const dir = process.argv[2];
if (!dir || !fs.existsSync(dir)) {
  console.error('usage: node scripts/integrity.mjs <out-dir>');
  process.exit(2);
}

const SKIP = new Set(['CNAME', 'integrity.json', 'integrity.sigstore.json']);

function walk(d, base = '') {
  const out = [];
  for (const name of fs.readdirSync(d).sort()) {
    if (name.startsWith('.')) continue;
    const rel = `${base}/${name}`;
    const full = path.join(d, name);
    const st = fs.statSync(full);
    if (st.isDirectory()) out.push(...walk(full, rel));
    else if (!SKIP.has(rel.slice(1))) out.push(rel);
  }
  return out;
}

let sha = process.env.GITHUB_SHA || '';
if (!sha) {
  try {
    sha = execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    sha = '';
  }
}

const files = {};
let bytes = 0;
for (const rel of walk(dir)) {
  const buf = fs.readFileSync(path.join(dir, rel));
  files[rel] = [createHash('sha256').update(buf).digest('hex'), buf.length];
  bytes += buf.length;
}

const manifest = {
  v: 1,
  sha: sha || null,
  ref: process.env.GITHUB_REF || null,
  builtAt: new Date().toISOString(),
  count: Object.keys(files).length,
  bytes,
  files,
};
fs.writeFileSync(path.join(dir, 'integrity.json'), `${JSON.stringify(manifest)}\n`);
console.log(`[integrity] ${manifest.count} files, ${(bytes / 1024 / 1024).toFixed(1)} MB, sha ${sha ? sha.slice(0, 7) : 'unknown'} -> ${path.join(dir, 'integrity.json')}`);

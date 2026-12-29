// WebP copies of the blog covers: `node scripts/covers.mjs`. Writes
// <name>.webp (full width) and <name>-640.webp next to each PNG in
// public/blog/covers. Committed, not built.
import sharp from 'sharp';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const dir = 'public/blog/covers';
for (const f of readdirSync(dir).filter((x) => x.endsWith('.png'))) {
  const base = join(dir, f.replace(/\.png$/, ''));
  await sharp(join(dir, f)).webp({ quality: 82 }).toFile(`${base}.webp`);
  await sharp(join(dir, f)).resize({ width: 640 }).webp({ quality: 80 }).toFile(`${base}-640.webp`);
  console.log(f, '->', Math.round(statSync(`${base}.webp`).size / 1024), 'KB,', Math.round(statSync(`${base}-640.webp`).size / 1024), 'KB at 640w');
}

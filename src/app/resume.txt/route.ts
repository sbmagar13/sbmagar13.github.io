import { IDENTITY, EDUCATION, CERTIFICATIONS } from '@/data/career';
import { CONTACT_LINES, JOBS, SUMMARY, commas, projects, range, skillGroups } from '@/app/resume.json/model';

// /resume.txt: the same resume as plain text for curl. 78 columns at most,
// printable ASCII only, sections underlined with dashes.
export const dynamic = 'force-static';

const WIDTH = 78;

// Middle dots become commas first (the resume's own convention), then
// anything outside printable ASCII is dropped.
function ascii(text: string): string {
  return commas(text)
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

// Greedy word wrap. `first` and `rest` are the indents for the first and
// the following lines; a word longer than the width gets its own line.
function wrap(text: string, first = '', rest = first): string[] {
  const words = ascii(text).split(' ').filter(Boolean);
  const lines: string[] = [];
  let line = first;
  let bare = true;
  for (const word of words) {
    const candidate = bare ? `${line}${word}` : `${line} ${word}`;
    if (candidate.length <= WIDTH || bare) {
      line = candidate;
      bare = false;
    } else {
      lines.push(line);
      line = `${rest}${word}`;
      bare = false;
    }
  }
  if (!bare) lines.push(line);
  return lines;
}

function section(title: string): string[] {
  return ['', title, '-'.repeat(title.length)];
}

function bullet(text: string): string[] {
  return wrap(text, '  - ', '    ');
}

export async function GET() {
  const out: string[] = [];

  out.push(ascii(IDENTITY.name).toUpperCase());
  out.push(ascii(IDENTITY.title));

  out.push(...section('CONTACT'));
  for (const line of CONTACT_LINES) out.push(...wrap(line));

  out.push(...section('SUMMARY'));
  out.push(...wrap(SUMMARY));

  out.push(...section('EXPERIENCE'));
  JOBS.forEach((job, i) => {
    if (i > 0) out.push('');
    out.push(...wrap(job.role));
    out.push(...wrap(job.note ? `${job.org} (${job.note}), ${job.location}` : `${job.org}, ${job.location}`));
    out.push(...wrap(job.period));
    for (const b of job.bullets) out.push(...bullet(b));
  });

  out.push(...section('PROJECTS'));
  projects().forEach((p, i) => {
    if (i > 0) out.push('');
    out.push(...wrap(`${p.name}, ${p.note}`));
    if (p.url) out.push(...wrap(p.url));
    out.push(...wrap(p.description, '  '));
    out.push(...wrap(p.keywords.join(', '), '  '));
  });

  out.push(...section('SKILLS'));
  for (const group of skillGroups()) {
    out.push(...wrap(`${group.name}: ${group.keywords.join(', ')}`, '', '  '));
  }

  out.push(...section('EDUCATION'));
  for (const edu of EDUCATION) {
    out.push(...wrap(edu.degree));
    out.push(...wrap(`${edu.institution}, ${edu.location}`));
    out.push(...wrap(range(edu.period)));
  }

  out.push(...section('CERTIFICATIONS'));
  for (const cert of CERTIFICATIONS) {
    out.push(...wrap(`${cert.title}, ${cert.issuer}, ${range(cert.year)}`, '', '  '));
  }

  out.push('');
  out.push(...wrap(`Also: ${IDENTITY.links.site}/resume.json and /resume.pdf`));
  out.push('');

  return new Response(out.join('\n'), {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}

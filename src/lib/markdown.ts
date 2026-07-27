// =============================================================================
// Markdown rendering for the blog: GFM, heading anchor ids, and build-time
// syntax highlighting via Shiki (rehype-pretty-code). Server-only — runs at
// static-export time, ships zero client JS.
// =============================================================================

import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkRehype from 'remark-rehype';
import rehypeSlug from 'rehype-slug';
import rehypePrettyCode from 'rehype-pretty-code';
import rehypeStringify from 'rehype-stringify';
import GithubSlugger from 'github-slugger';

export interface TocEntry {
  id: string;
  text: string;
  depth: 2 | 3;
}

export async function renderMarkdown(content: string): Promise<string> {
  const file = await unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkRehype)
    .use(rehypeSlug)
    .use(rehypePrettyCode, {
      theme: 'one-dark-pro',
      keepBackground: false,
      defaultLang: 'text',
    })
    .use(rehypeStringify)
    .process(content);

  return String(file);
}

// Extract h2/h3 headings for a table of contents. Ids must match what
// rehype-slug produces, so we run the same slugger over the same text
// content (inline-code backticks stripped, since slugging uses text only).
export function extractToc(content: string): TocEntry[] {
  const slugger = new GithubSlugger();
  const entries: TocEntry[] = [];
  let inFence = false;

  for (const line of content.split('\n')) {
    if (/^(```|~~~)/.test(line.trim())) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;

    const match = /^(#{2,3})\s+(.*)$/.exec(line);
    if (!match) continue;

    const depth = match[1].length as 2 | 3;
    const text = match[2]
      .replace(/`([^`]*)`/g, '$1')
      .replace(/\*\*([^*]*)\*\*/g, '$1')
      .replace(/\*([^*]*)\*/g, '$1')
      .trim();

    entries.push({ id: slugger.slug(text), text, depth });
  }

  return entries;
}

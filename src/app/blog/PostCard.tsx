import Link from '@/components/Site/Link';
import type { ComponentProps } from 'react';
import type { BlogPost } from '@/utils/blog';

// Frontmatter dates are plain YYYY-MM-DD strings. Format them in UTC so the
// day never shifts with the build machine's time zone.
const DATE = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

export function formatDate(iso: string): string {
  return DATE.format(new Date(iso));
}

// The house link: ink text, a hairline underline that turns to the signal
// colour on hover. Shared by every blog page.
export const linkClass =
  'text-ink underline decoration-rule underline-offset-[3px] hover:decoration-signal';

// "5 min read. Part 2 of "vim, plainly"" for the meta line under a title.
export function postMeta(post: BlogPost): string {
  const series =
    post.series && post.part ? `. Part ${post.part} of “${post.series}”` : '';
  return `${post.readTime} read${series}`;
}

// One post as a hairline row: the date in a left column, the title, excerpt
// and reading time on the right. The same shape as the Writing section on
// the home page; the columns collapse under 640px.
export default function PostRow({
  post,
  compact = false,
  headingLevel: Heading = 'h3',
}: {
  post: BlogPost;
  compact?: boolean;
  // h3 under a section heading (the blog index), h2 when the list follows
  // the page title directly (a tag page), so the outline never skips a level.
  headingLevel?: 'h2' | 'h3';
}) {
  return (
    <li className="grid gap-x-6 gap-y-1 border-b border-rule py-5 sm:grid-cols-[6rem_1fr]" data-cursor="Read">
      <time
        dateTime={post.date}
        className="text-sm text-ink-3 [font-variation-settings:'wdth'_90] sm:pt-[0.15rem] sm:text-[0.9375rem]"
      >
        {formatDate(post.date)}
      </time>
      <div className="min-w-0">
        <Heading className="text-[1.125rem] font-semibold leading-snug tracking-tight">
          <Link href={`/blog/${post.slug}/`} className={linkClass}>
            <span style={{ viewTransitionName: `post-${post.slug}` }}>{post.title}</span>
          </Link>
        </Heading>
        {compact ? null : (
          <p className="mt-1.5 max-w-[60ch] text-[0.9375rem] leading-normal text-ink-2">
            {post.excerpt}
          </p>
        )}
        <p className="mt-1.5 text-sm text-ink-3">{postMeta(post)}</p>
      </div>
    </li>
  );
}

// The list the rows sit in: a top hairline, no bullets, the home page's
// measure. Extra props (aria-label, id) go straight onto the <ul>.
export function PostList({
  posts,
  compact = false,
  headingLevel = 'h3',
  className = '',
  ...rest
}: { posts: BlogPost[]; compact?: boolean; headingLevel?: 'h2' | 'h3' } & ComponentProps<'ul'>) {
  return (
    <ul className={`m-0 max-w-[780px] list-none border-t border-rule p-0 ${className}`} data-cascade="" {...rest}>
      {posts.map((post) => (
        <PostRow key={post.slug} post={post} compact={compact} headingLevel={headingLevel} />
      ))}
    </ul>
  );
}

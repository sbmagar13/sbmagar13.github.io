import Link from 'next/link';
import type { BlogPost } from '@/utils/blog';

// A post card with the cover on top and a Vim-statusline-style meta strip on
// the bottom — the same visual language as the cover images themselves.
export default function PostCard({ post }: { post: BlogPost }) {
  return (
    <article className="group flex flex-col overflow-hidden rounded-lg border border-slate-800/80 bg-slate-900/40 transition-colors hover:border-slate-700">
      {post.cover ? (
        <Link href={`/blog/${post.slug}/`} className="block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={post.cover}
            alt=""
            width={1200}
            height={630}
            loading="lazy"
            className="aspect-[1200/630] w-full object-cover"
          />
        </Link>
      ) : null}

      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-lg font-semibold leading-snug text-slate-100">
          <Link
            href={`/blog/${post.slug}/`}
            className="transition-colors group-hover:text-cyan-300"
          >
            {post.title}
          </Link>
        </h3>
        <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-400">{post.excerpt}</p>
      </div>

      <div className="flex items-stretch border-t border-slate-800/80 bg-slate-900/80 font-mono text-[11px]">
        <span className="flex items-center bg-cyan-300/90 px-3 font-bold uppercase tracking-wide text-slate-950">
          {post.series && post.part ? `part ${post.part}` : 'post'}
        </span>
        <span className="flex items-center px-3 text-slate-500">{post.date}</span>
        <span className="ml-auto flex items-center px-3 text-slate-500">{post.readTime}</span>
      </div>
    </article>
  );
}

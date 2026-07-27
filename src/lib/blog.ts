import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';
import { BlogPost } from '@/utils/blog';

const blogDirectory = path.join(process.cwd(), 'content/blog');

export function getBlogSlugs() {
  return fs.readdirSync(blogDirectory)
    .filter(file => file.endsWith('.md'))
    .map(file => file.replace(/\.md$/, ''));
}

export function getBlogPostBySlug(slug: string): BlogPost {
  const fullPath = path.join(blogDirectory, `${slug}.md`);
  const fileContents = fs.readFileSync(fullPath, 'utf8');
  const { data, content } = matter(fileContents);
  
  return {
    id: data.id,
    title: data.title,
    excerpt: data.excerpt,
    date: data.date,
    readTime: data.readTime,
    tags: data.tags,
    featured: data.featured,
    slug,
    content,
    cover: data.cover,
    series: data.series,
    part: data.part
  };
}

export function getAllBlogPosts(): BlogPost[] {
  try {
    const slugs = getBlogSlugs();
    const posts = slugs.map(slug => getBlogPostBySlug(slug));
    
    // Sort posts by date (newest first); same-day posts fall back to id order
    // so a series published together lists part 1 first.
    return posts.sort((a, b) => {
      const dateDiff = new Date(b.date).getTime() - new Date(a.date).getTime();
      if (dateDiff !== 0) return dateDiff;
      return a.id - b.id;
    });
  } catch (error) {
    console.error('Error loading blog posts:', error);
    return [];
  }
}

// Chronological neighbours (older / newer), independent of series.
export function getAdjacentPosts(slug: string): {
  older: BlogPost | null;
  newer: BlogPost | null;
} {
  const posts = getAllBlogPosts(); // newest first
  const index = posts.findIndex(post => post.slug === slug);
  if (index === -1) return { older: null, newer: null };
  return {
    newer: index > 0 ? posts[index - 1] : null,
    older: index < posts.length - 1 ? posts[index + 1] : null,
  };
}

// All posts of a series, in part order.
export function getSeriesPosts(series: string): BlogPost[] {
  return getAllBlogPosts()
    .filter(post => post.series === series)
    .sort((a, b) => (a.part ?? 0) - (b.part ?? 0));
}

// Related posts ranked by shared-tag count, excluding the post itself and
// (by default) its own series siblings, which the series box already shows.
export function getRelatedPosts(post: BlogPost, limit = 3): BlogPost[] {
  return getAllBlogPosts()
    .filter(candidate => candidate.slug !== post.slug)
    .filter(candidate => !post.series || candidate.series !== post.series)
    .map(candidate => ({
      candidate,
      score: candidate.tags.filter(tag => post.tags.includes(tag)).length,
    }))
    .filter(entry => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(entry => entry.candidate);
}

// Unique tags with post counts, most-used first.
export function getAllTags(): { tag: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const post of getAllBlogPosts()) {
    for (const tag of post.tags) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return Array.from(counts, ([tag, count]) => ({ tag, count })).sort(
    (a, b) => b.count - a.count || a.tag.localeCompare(b.tag)
  );
}

export function getPostsByTag(tag: string): BlogPost[] {
  return getAllBlogPosts().filter(post => post.tags.includes(tag));
}

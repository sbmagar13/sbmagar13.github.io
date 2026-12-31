import github from '@/data/github.json';

// Which commit this export is: the sha the deploy workflow built (or HEAD
// when built by hand) and when. The quality workflow polls this after a
// deploy to know the new version is live before it measures it; /run shows
// the same sha as the image tag.
export const dynamic = 'force-static';

export async function GET() {
  const build = (github as { build?: { sha?: string; at?: string } }).build;
  return Response.json(
    { sha: build?.sha ?? null, builtAt: build?.at ?? null, snapshotAt: github.generatedAt },
    { headers: { 'Cache-Control': 'no-cache' } },
  );
}

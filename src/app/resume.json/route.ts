import { resumeJson } from './model';

// /resume.json: the resume in the JSON Resume schema, built at export time
// from career.ts through the same derivation the printed resume uses.
export const dynamic = 'force-static';

export async function GET() {
  const body = `${JSON.stringify(resumeJson(), null, 2)}\n`;
  return new Response(body, {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}

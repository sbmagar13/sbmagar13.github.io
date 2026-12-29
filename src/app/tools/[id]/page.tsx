import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import ToolPage, { toolMetadata } from '../ToolPage';
import { TOOLS } from '../tools';

// One route per registry entry, so each utility has a URL of its own
// (/tools/ports/?port=22 reads better than /tools/?port=22#ports). The hub
// at /tools/ still shows all twelve.

type Params = Promise<{ id: string }>;

// The set of ids is closed, so anything else is a 404 rather than a build.
export const dynamicParams = false;

const known = (id: string) => TOOLS.some((t) => t.id === id);

export function generateStaticParams() {
  return TOOLS.map((t) => ({ id: t.id }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  if (!known(id)) notFound();
  return toolMetadata(id);
}

export default async function Page({ params }: { params: Params }) {
  const { id } = await params;
  if (!known(id)) notFound();
  return <ToolPage id={id} />;
}

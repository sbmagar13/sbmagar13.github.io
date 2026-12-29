// The shape of one row in the palette. The index at /search.json is a flat
// list of these, built at export time from the registries; the client adds
// a few actions of its own.

export type Group = 'page' | 'play' | 'tool' | 'learn' | 'term' | 'fact' | 'post' | 'port' | 'code' | 'exit' | 'action';

export interface Item {
  id: string;
  title: string;
  // One quiet line under the title.
  hint: string;
  group: Group;
  href: string;
  // Extra words to match on, space separated.
  keys?: string;
}

export const GROUP_LABEL: Record<Group, string> = {
  page: 'page',
  play: 'play',
  tool: 'tool',
  learn: 'learn',
  term: 'glossary',
  fact: 'true thing',
  post: 'writing',
  port: 'port',
  code: 'http',
  exit: 'exit code',
  action: 'action',
};

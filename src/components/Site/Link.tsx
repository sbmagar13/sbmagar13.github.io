'use client';

// next/link with a page transition on click. Same props, same prefetching;
// only a plain left click on an internal link is intercepted, and only when
// a transition is possible. Everything else falls through to next/link.

import NextLink from 'next/link';
import type { ComponentProps, MouseEvent } from 'react';
import { useNavigate } from './transitions';

type Props = ComponentProps<typeof NextLink>;

export default function Link({ href, onClick, target, ...rest }: Props) {
  const navigate = useNavigate();
  const h = typeof href === 'string' ? href : (href.pathname ?? '');
  const internal = h.startsWith('/') && !h.startsWith('//');
  return (
    <NextLink
      href={href}
      target={target}
      {...rest}
      onClick={(e: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(e);
        if (e.defaultPrevented || !navigate || !internal) return;
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        if (target && target !== '_self') return;
        e.preventDefault();
        navigate(typeof href === 'string' ? href : h);
      }}
    />
  );
}

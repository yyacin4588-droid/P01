'use client';

import { useServerInsertedHTML } from 'next/navigation';
import { useRef } from 'react';

const THEME_SCRIPT = [
  '(function(){try{',
  "var stored=window.localStorage.getItem('p01-theme');",
  "var dark=stored==='dark'||((!stored||stored==='system')&&window.matchMedia('(prefers-color-scheme: dark)').matches);",
  "document.documentElement.classList.toggle('dark',dark);",
  '}catch(e){}})();',
].join('');

/**
 * Applies the persisted theme before the first paint. `useServerInsertedHTML`
 * emits the inline script into the server document only, so client-side
 * navigations never create a `<script>` element (which React warns about and
 * never executes). The class it sets on `<html>` persists across navigations.
 */
export function ThemeScript({ nonce }: { readonly nonce?: string }) {
  const inserted = useRef(false);

  useServerInsertedHTML(() => {
    if (inserted.current) {
      return null;
    }
    inserted.current = true;
    return (
      <script nonce={nonce} dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
    );
  });

  return null;
}

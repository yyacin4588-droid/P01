export function ThemeScript({ nonce }: { readonly nonce?: string }) {
  const script = [
    '(function(){try{',
    "var stored=window.localStorage.getItem('p01-theme');",
    "var dark=stored==='dark'||((!stored||stored==='system')&&window.matchMedia('(prefers-color-scheme: dark)').matches);",
    "document.documentElement.classList.toggle('dark',dark);",
    '}catch(e){}})();',
  ].join('');

  return <script nonce={nonce} dangerouslySetInnerHTML={{ __html: script }} />;
}

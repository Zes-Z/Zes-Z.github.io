declare const __BLOG_CONTENT_RELATIVE__: string;
declare const __BLOG_CONTENT_ABSOLUTE__: string;

/** Keep glob lookup keys stable when assets live outside an Astro theme root. */
export function normalizeContentGlob<T>(entries: Record<string, T>): Record<string, T> {
  const relative = typeof __BLOG_CONTENT_RELATIVE__ === 'string' ? __BLOG_CONTENT_RELATIVE__ : 'src/content';
  const absolute = typeof __BLOG_CONTENT_ABSOLUTE__ === 'string' ? __BLOG_CONTENT_ABSOLUTE__ : '';
  const prefixes = ['@content', absolute, '/@fs' + absolute, relative, '/' + relative, '/src/content'].filter(Boolean).map(value => value.replace(/\/$/, '') + '/');
  return Object.fromEntries(Object.entries(entries).map(([key, value]) => {
    const normalized = key.replaceAll('\\', '/');
    const prefix = prefixes.find(prefix => normalized.startsWith(prefix));
    return [prefix ? '@content/' + normalized.slice(prefix.length) : normalized, value];
  }));
}

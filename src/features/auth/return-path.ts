// Allows only paths in this app, so a crafted link can't send people to another site after sign-in.
export function safeReturnPath(path: string | null | undefined, fallback = '/start'): string {
  if (!path?.startsWith('/')) return fallback;
  const base = 'http://app.invalid';
  const url = URL.parse(path, base);
  // A cleaned-up path can start with // again, such as /.//evil.example, which is another site.
  if (url?.origin !== base || url.pathname.startsWith('//')) return fallback;
  return url.pathname + url.search;
}

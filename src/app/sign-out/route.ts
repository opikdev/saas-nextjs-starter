import { getAuth } from '@/features/auth/server';
import { getEnv } from '@/lib/env';

// A plain form posts here, so signing out works before the page's scripts load. The redirect is a
// full page load, so nothing from this account stays in memory.
export async function POST(request: Request): Promise<Response> {
  // Better Auth checks this only for requests with a cookie. Without it, another site could sign
  // people out, because the answer clears the cookie either way.
  if (request.headers.get('origin') !== new URL(getEnv().APP_URL).origin) {
    return new Response('This request came from another site.', { status: 403 });
  }
  const { headers } = await getAuth().api.signOut({
    headers: request.headers,
    returnHeaders: true,
  });
  headers.set('location', '/');
  return new Response(null, { status: 303, headers });
}

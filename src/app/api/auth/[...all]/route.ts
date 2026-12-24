import { NextRequest } from 'next/server';
import { clientIpHeader, getAuth } from '@/features/auth/server';
import { clientIp } from '@/lib/client-ip';
import { getEnv } from '@/lib/env';

function handler(request: Request): Promise<Response> {
  const { method, body } = request;
  const headers = new Headers(request.headers);
  const ip = clientIp(headers.get('x-forwarded-for'), getEnv().TRUSTED_PROXY_HOPS);
  headers.delete(clientIpHeader);
  if (ip) headers.set(clientIpHeader, ip);
  return getAuth().handler(new NextRequest(request.url, { method, headers, body, duplex: 'half' }));
}

export { handler as GET, handler as POST };

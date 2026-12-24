import { isIP } from 'node:net';

// Each trusted proxy appends the address it saw, so only the last `hops` entries can be believed.
export function clientIp(forwardedFor: string | null, hops: number): string | undefined {
  const address = forwardedFor?.split(',').at(-hops)?.trim();
  return address && isIP(address) ? address : undefined;
}

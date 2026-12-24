import { expect, it } from 'vitest';
import { clientIp } from '@/lib/client-ip';

it.each([
  ['203.0.113.7', 1, '203.0.113.7'],
  ['6.6.6.6, 203.0.113.7', 1, '203.0.113.7'],
  ['6.6.6.6, 203.0.113.7, 10.0.0.1', 2, '203.0.113.7'],
  ['2001:db8::1', 1, '2001:db8::1'],
  ['203.0.113.7', 2, undefined],
  ['not-an-address', 1, undefined],
  [null, 1, undefined],
])('%s behind %i proxies is %s', (header, hops, expected) => {
  expect(clientIp(header, hops)).toBe(expected);
});

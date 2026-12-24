import { expect, it } from 'vitest';
import { safeReturnPath } from '@/features/auth/return-path';

it.each([
  ['/notes/1?before=2', '/notes/1?before=2'],
  ['/settings', '/settings'],
  ['https://evil.example', '/start'],
  ['//evil.example', '/start'],
  ['/\\evil.example', '/start'],
  ['/.//evil.example', '/start'],
  ['/a/..//evil.example', '/start'],
  ['/%2e//evil.example', '/start'],
  ['/.\\\\evil.example', '/start'],
  ['/\t/evil.example', '/start'],
  ['javascript:alert(1)', '/start'],
  ['', '/start'],
  [undefined, '/start'],
])('%s goes to %s', (path, expected) => {
  expect(safeReturnPath(path)).toBe(expected);
});

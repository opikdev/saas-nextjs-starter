import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const files = readdirSync('src', { recursive: true, encoding: 'utf8' })
  .filter((file) => /\.tsx?$/.test(file))
  .map((file) => ({ file, source: readFileSync(`src/${file}`, 'utf8') }));

const imports = (source: string) =>
  [...source.matchAll(/(?:from|import) '([^']+)'/g)].map((match) => match[1] ?? '');

const shared = ['@/features/auth/user', '@/features/teams/member'];

describe('architecture', () => {
  it('keeps features apart, except for finding the user and their team', () => {
    const violations = files.flatMap(({ file, source }) => {
      const [top, feature] = file.split('/');
      if (top !== 'features') return [];
      return imports(source)
        .filter((path) => path.startsWith('@/features/') && !shared.includes(path))
        .filter((path) => !path.startsWith(`@/features/${feature}/`))
        .map((path) => `${file} -> ${path}`);
    });
    expect(violations).toEqual([]);
  });

  it('keeps every file that reads the database out of the browser', () => {
    const missing = files
      .filter(({ source }) => imports(source).includes('@/db/client'))
      .filter(({ file }) => !file.startsWith('app/'))
      .filter(({ source }) => !source.startsWith("import 'server-only';"));
    expect(missing.map(({ file }) => file)).toEqual([]);
  });

  it('makes every feature’s data functions check the user or the team themselves', () => {
    const data = files.filter(({ file }) => /^features\/[^/]+\/data\.ts$/.test(file));
    for (const { file, source } of data) {
      const bodies = source.split(/^export async function /m).slice(1);
      const open = bodies.filter(
        (body) => !/require(User|Member|Owner)\(|await own\w+\(/.test(body),
      );
      expect(open.map((body) => `${file}: ${body.split('(')[0]}`)).toEqual([]);
    }
  });
});

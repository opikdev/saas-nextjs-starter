import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import pg from 'pg';
import { expect, inject, it } from 'vitest';

const run = promisify(execFile);

it('several servers can migrate at once', async () => {
  const env = { ...process.env, MIGRATION_DATABASE_URL: inject('ownerDatabaseUrl') };
  const runs = await Promise.all([1, 2, 3].map(() => run('node', ['src/db/migrate.ts'], { env })));
  for (const { stdout } of runs) expect(stdout).toContain('Migrations applied');
});

it('the app’s database user cannot change the schema', async () => {
  const client = new pg.Client({ connectionString: inject('databaseUrl') });
  await client.connect();
  try {
    await expect(client.query('create table intruder (id int)')).rejects.toThrow(
      'permission denied',
    );
    await expect(client.query('drop table users')).rejects.toThrow('must be owner');
  } finally {
    await client.end();
  }
});

import { inject, vi } from 'vitest';

Object.assign(process.env, {
  APP_URL: 'http://localhost:3000',
  AUTH_SECRET: 'test-test-test-test-test-test-test-test',
  DATABASE_URL: inject('databaseUrl'),
});

// Next.js runs these after the response. Tests have no response to wait for.
vi.mock('next/server', async (original) => ({
  ...(await original<typeof import('next/server')>()),
  after: (task: () => Promise<void>) => void task(),
}));

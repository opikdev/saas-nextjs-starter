import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const path = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@': path('./src'),
      // The real package throws unless Next.js loads it.
      'server-only': path('./test/empty.ts'),
    },
  },
  test: {
    include: ['test/unit/**/*.test.ts', 'test/integration/**/*.test.ts'],
    globalSetup: ['test/global-setup.ts'],
    setupFiles: ['test/setup.ts'],
    testTimeout: 15_000,
    hookTimeout: 120_000,
    coverage: {
      provider: 'v8',
      // Pages and components run in the browser tests instead.
      include: ['src/db/client.ts', 'src/features/**/*.ts', 'src/lib/*.ts', 'src/proxy.ts'],
      exclude: [
        'src/features/auth/client.ts',
        'src/features/auth/use-auth-form.ts',
        'src/lib/check-env.ts',
      ],
      thresholds: { lines: 90, branches: 85, functions: 90, statements: 90 },
    },
  },
});

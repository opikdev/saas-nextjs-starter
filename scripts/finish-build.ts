import { cp, rm } from 'node:fs/promises';
import { build } from 'esbuild';

const output = '.next/standalone';

// Next.js leaves these out of the standalone folder, because a CDN can serve them instead.
await cp('.next/static', `${output}/.next/static`, { recursive: true });

// Single files, so the production image can migrate the database without node_modules.
await build({
  entryPoints: ['src/db/migrate.ts', 'src/db/seed.ts'],
  outdir: output,
  outExtension: { '.js': '.mjs' },
  bundle: true,
  platform: 'node',
  target: 'node26',
  format: 'esm',
  external: ['pg-native'],
  banner: {
    js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
  },
});
await cp('migrations', `${output}/migrations`, { recursive: true });

// Next.js copies these in. Settings, and the secrets in them, come from the server instead.
for (const file of ['.env', '.env.production']) await rm(`${output}/${file}`, { force: true });

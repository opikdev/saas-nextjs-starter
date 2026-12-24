import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fakeStripeKeys, startFakeStripe } from './fake-stripe.ts';
import { isPortFree, type LocalPostgres, startPostgres } from './postgres.ts';

const defaultPort = 3000;
const pretendStripeData = '.data/stripe.json';

const shellPort = process.env.PORT;
if (existsSync('.env')) process.loadEnvFile('.env');

let postgres: LocalPostgres | undefined;
let fakeStripe: Awaited<ReturnType<typeof startFakeStripe>> | undefined;
let appUrl = '';
let stopping = false;
const children = new Set<ReturnType<typeof spawn>>();

function start(args: string[], env: NodeJS.ProcessEnv) {
  const child = spawn(process.execPath, args, { stdio: 'inherit', env });
  children.add(child);
  return new Promise<number>((done) => {
    child.once('exit', (code) => {
      children.delete(child);
      done(code ?? 1);
    });
  });
}

async function runOnce(script: string, env: NodeJS.ProcessEnv) {
  const code = await start([script], env);
  if (code !== 0 && !stopping) throw new Error(`${script} failed`);
}

// Kept between runs, so restarting doesn't sign everyone out.
async function localSecret(): Promise<string> {
  const file = '.data/auth-secret';
  const saved = await readFile(file, 'utf8').catch(() => undefined);
  if (saved) return saved;
  const secret = randomBytes(32).toString('hex');
  await mkdir('.data', { recursive: true });
  await writeFile(file, secret, { mode: 0o600 });
  return secret;
}

// Next.js writes its port here once it listens. Without this check, another copy of the project
// that took the same port first would look like this one.
async function isListening(port: number, since: number): Promise<boolean> {
  const file = '.next/dev/lock';
  const [text, info] = await Promise.all([
    readFile(file, 'utf8').catch(() => ''),
    stat(file).catch(() => undefined),
  ]);
  return Boolean(info && info.mtimeMs >= since && text.includes(`"port":${port}`));
}

async function serve(port: number, env: NodeJS.ProcessEnv) {
  const url = `http://localhost:${port}`;
  appUrl = url;
  const since = Date.now();
  let ready = false;
  let exited = false;
  const next = createRequire(import.meta.url).resolve('next/dist/bin/next');
  const finished = start([next, 'dev', '--port', String(port)], {
    ...env,
    APP_URL: env.APP_URL || url,
  }).finally(() => {
    exited = true;
  });

  while (!exited && !ready) {
    await new Promise((done) => setTimeout(done, 200));
    if (!(await isListening(port, since))) continue;
    ready = (await fetch(`${url}/readyz`).catch(() => undefined))?.ok ?? false;
  }
  if (ready) {
    const account = postgres ? '\nSign in as demo@example.com with demo-password-123' : '';
    const inbox = env.SMTP_URL ? '' : `\nRead sent emails on ${url}/dev/emails`;
    const payments = fakeStripe ? '\nPayments are pretend, so no money moves' : '';
    console.log(`\nApp ready on ${url}${account}${inbox}${payments}\n`);
  }
  return { ready, code: await finished };
}

// A port set in the shell is a request, so a taken one is an error. Otherwise try the next one.
async function choosePort(): Promise<number> {
  let port = Number(shellPort || process.env.PORT || defaultPort);
  while (!(await isPortFree(port))) {
    if (shellPort) throw new Error(`Port ${port} is taken. Set PORT to a free one.`);
    port += 1;
  }
  return port;
}

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
  process.on(signal, () => {
    stopping = true;
    for (const child of children) child.kill('SIGTERM');
  });
}

async function main(): Promise<number> {
  const env: NodeJS.ProcessEnv = { ...process.env };
  env.AUTH_SECRET ||= await localSecret();
  if (!env.DATABASE_URL) {
    console.log('Starting local Postgres in .data/postgres');
    postgres = await startPostgres('.data/postgres');
    env.DATABASE_URL = postgres.appUrl;
    env.MIGRATION_DATABASE_URL = postgres.ownerUrl;
    if (!stopping) await runOnce('src/db/migrate.ts', env);
    if (!stopping) await runOnce('src/db/seed.ts', env);
  }
  if (env.STRIPE_SECRET_KEY && postgres && existsSync(pretendStripeData)) {
    throw new Error(
      'The local data has pretend Stripe customers, which your Stripe account does not know. Delete the .data folder to start fresh, or remove STRIPE_SECRET_KEY.',
    );
  }
  if (!env.STRIPE_SECRET_KEY) {
    fakeStripe = await startFakeStripe({
      file: pretendStripeData,
      webhookUrl: () => `${appUrl}/api/stripe/webhook`,
    });
    env.STRIPE_API_URL = fakeStripe.url;
    env.STRIPE_SECRET_KEY = fakeStripeKeys.secretKey;
    env.STRIPE_WEBHOOK_SECRET = fakeStripeKeys.webhookSecret;
  }
  if (stopping) return 0;

  while (true) {
    const port = await choosePort();
    const { ready, code } = await serve(port, env);
    if (stopping) return 0;
    // Another copy started at the same moment and took the port first, so try the next one.
    if (ready || code === 0 || shellPort || (await isPortFree(port))) return code;
  }
}

try {
  process.exitCode = await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  if (error instanceof Error && error.cause) console.error(error.cause);
  process.exitCode = 1;
} finally {
  stopping = true;
  await fakeStripe?.stop();
  await postgres?.stop();
}

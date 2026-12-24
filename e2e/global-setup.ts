import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SMTPServer } from 'smtp-server';
import { fakeStripeKeys, startFakeStripe } from '../scripts/fake-stripe.ts';
import { anyFreePort, startPostgres } from '../scripts/postgres.ts';

const server = '.next/standalone';

async function startMailbox(folder: string) {
  let count = 0;
  const smtp = new SMTPServer({
    authOptional: true,
    disabledCommands: ['STARTTLS'],
    onData(stream, _session, done) {
      const chunks: Buffer[] = [];
      stream.on('data', (chunk) => chunks.push(chunk));
      stream.on('end', () => {
        count += 1;
        const name = `${String(count).padStart(4, '0')}.eml`;
        writeFile(join(folder, name), Buffer.concat(chunks)).then(() => done(), done);
      });
    },
  });
  await new Promise<void>((done) => smtp.listen(0, '127.0.0.1', done));
  return { smtp, port: (smtp.server.address() as { port: number }).port };
}

// Runs the production build with its own database, mail server, and pretend Stripe. Needs no Docker.
export default async function setup() {
  if (!existsSync(`${server}/server.js`)) throw new Error('Run pnpm build first');
  const folder = await mkdtemp(join(tmpdir(), 'app-e2e-'));
  const mail = await mkdtemp(join(folder, 'mail-'));
  const postgres = await startPostgres(join(folder, 'postgres'), { durable: false });
  const { smtp, port: smtpPort } = await startMailbox(mail);
  const port = await anyFreePort();
  const url = `http://localhost:${port}`;
  const stripe = await startFakeStripe({ webhookUrl: () => `${url}/api/stripe/webhook` });
  const env = {
    PATH: process.env.PATH,
    NODE_ENV: 'production' as const,
    PORT: String(port),
    APP_URL: url,
    AUTH_SECRET: randomBytes(32).toString('hex'),
    DATABASE_URL: postgres.appUrl,
    SMTP_URL: `smtp://127.0.0.1:${smtpPort}`,
    EMAIL_FROM: 'Notes <notes@example.com>',
    STRIPE_SECRET_KEY: fakeStripeKeys.secretKey,
    STRIPE_WEBHOOK_SECRET: fakeStripeKeys.webhookSecret,
    STRIPE_API_URL: stripe.url,
  };
  execFileSync('node', ['migrate.mjs'], {
    cwd: server,
    env: { ...env, MIGRATION_DATABASE_URL: postgres.ownerUrl },
  });
  const app = spawn('node', ['server.js'], { cwd: server, env, stdio: 'inherit' });
  const teardown = async () => {
    if (app.exitCode === null) {
      app.kill('SIGTERM');
      await once(app, 'exit');
    }
    await stripe.stop();
    await new Promise<void>((done) => smtp.close(done));
    await postgres.stop();
    await rm(folder, { recursive: true, force: true });
  };

  const deadline = Date.now() + 30_000;
  while (!(await fetch(`${url}/readyz`).catch(() => undefined))?.ok) {
    if (app.exitCode !== null || Date.now() > deadline) {
      await teardown();
      throw new Error('The app did not start');
    }
    await new Promise((done) => setTimeout(done, 100));
  }
  process.env.E2E_URL = url;
  process.env.E2E_MAIL = mail;
  return teardown;
}

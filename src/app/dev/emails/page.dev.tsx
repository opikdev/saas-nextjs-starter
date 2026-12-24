import { readdir, readFile } from 'node:fs/promises';
import type { Metadata } from 'next';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { PageHeading } from '@/components/page-heading';
import { type Email, outboxFolder } from '@/lib/email';

export const metadata: Metadata = { title: 'Local inbox' };

async function Emails() {
  await connection();
  const files = (await readdir(outboxFolder).catch(() => [])).sort().reverse().slice(0, 50);
  if (files.length === 0) return <p>No emails yet. Create an account to get one.</p>;
  const emails = await Promise.all(
    files.map(async (file) => {
      const email = JSON.parse(await readFile(`${outboxFolder}/${file}`, 'utf8'));
      return { file, ...(email as Email & { sentAt: string }) };
    }),
  );
  return (
    <ul className="divide-y divide-border border-y border-border">
      {emails.map((email) => (
        <li key={email.file} className="space-y-2 py-4">
          <h2 className="font-medium">{email.subject}</h2>
          <p className="text-sm text-muted-foreground">{`To ${email.to} at ${email.sentAt}`}</p>
          <p>{email.text}</p>
          {email.action && (
            <a href={email.action.url} className="underline underline-offset-4">
              {email.action.label}
            </a>
          )}
        </li>
      ))}
    </ul>
  );
}

export default function EmailsPage() {
  return (
    <main className="mx-auto max-w-2xl space-y-6 px-4 py-16">
      <PageHeading>Local inbox</PageHeading>
      <p className="text-muted-foreground">
        Emails the app sent while running with pnpm dev. This page isn’t in production builds.
      </p>
      <Suspense fallback={<p role="status">Loading emails…</p>}>
        <Emails />
      </Suspense>
    </main>
  );
}

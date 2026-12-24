import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { PageHeading } from '@/components/page-heading';
import { Alert } from '@/components/ui/alert';
import { ResetPasswordForm } from '@/features/auth/components';
import { firstValue } from '@/lib/search-params';

export const metadata: Metadata = { title: 'Choose a password' };

async function ResetPassword({ searchParams }: Pick<PageProps<'/reset-password'>, 'searchParams'>) {
  const token = firstValue((await searchParams).token);
  if (token) return <ResetPasswordForm token={token} />;
  return (
    <>
      <Alert variant="destructive">That link is invalid or has expired.</Alert>
      <Link href="/forgot-password" className="underline underline-offset-4">
        Get a new link
      </Link>
    </>
  );
}

export default function ResetPasswordPage({ searchParams }: PageProps<'/reset-password'>) {
  return (
    <>
      <PageHeading>Choose a password</PageHeading>
      <Suspense fallback={<p>Checking your link…</p>}>
        <ResetPassword searchParams={searchParams} />
      </Suspense>
    </>
  );
}

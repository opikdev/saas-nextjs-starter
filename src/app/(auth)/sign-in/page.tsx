import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { PageHeading } from '@/components/page-heading';
import { Alert } from '@/components/ui/alert';
import { SignInForm } from '@/features/auth/components';

export const metadata: Metadata = { title: 'Sign in' };

async function Message({ searchParams }: Pick<PageProps<'/sign-in'>, 'searchParams'>) {
  const { reset } = await searchParams;
  return reset ? <Alert role="status">Password saved. Sign in with it.</Alert> : null;
}

export default function SignInPage({ searchParams }: PageProps<'/sign-in'>) {
  return (
    <>
      <PageHeading>Sign in</PageHeading>
      <Suspense>
        <Message searchParams={searchParams} />
      </Suspense>
      <SignInForm />
      <p className="flex justify-between text-sm">
        <Link href="/sign-up" className="underline underline-offset-4">
          Create account
        </Link>
        <Link href="/forgot-password" className="underline underline-offset-4">
          Forgot password?
        </Link>
      </p>
    </>
  );
}

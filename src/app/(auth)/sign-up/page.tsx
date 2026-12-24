import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeading } from '@/components/page-heading';
import { SignUpForm } from '@/features/auth/components';

export const metadata: Metadata = { title: 'Create your account' };

export default function SignUpPage() {
  return (
    <>
      <PageHeading>Create your account</PageHeading>
      <SignUpForm />
      <p className="text-sm">
        Have an account?{' '}
        <Link href="/sign-in" className="underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </>
  );
}

import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeading } from '@/components/page-heading';
import { ForgotPasswordForm } from '@/features/auth/components';

export const metadata: Metadata = { title: 'Reset your password' };

export default function ForgotPasswordPage() {
  return (
    <>
      <PageHeading>Reset your password</PageHeading>
      <ForgotPasswordForm />
      <p className="text-sm">
        <Link href="/sign-in" className="underline underline-offset-4">
          Back to sign in
        </Link>
      </p>
    </>
  );
}

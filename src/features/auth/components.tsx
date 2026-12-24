'use client';

import Link from 'next/link';
import { type ComponentProps, useState } from 'react';
import { FormField } from '@/components/form-field';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { authClient } from './client';
import { safeReturnPath } from './return-path';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
} from './schema';
import { useAuthForm } from './use-auth-form';

const formClass = 'space-y-5';

function Field({
  label,
  hint,
  error,
  ...input
}: { label: string; hint?: string; error: string | undefined } & ComponentProps<'input'>) {
  return (
    <FormField label={label} error={error} {...(hint && { hint })}>
      {(props) => <Input {...input} {...props} />}
    </FormField>
  );
}

function FormError({ children }: { children: string | undefined }) {
  return children ? <Alert variant="destructive">{children}</Alert> : null;
}

function CheckInbox({ children }: { children: string }) {
  return (
    <Alert role="status">
      <p>{children}</p>
      {process.env.NODE_ENV === 'development' && (
        <p>
          In development, emails go to the{' '}
          <Link href="/dev/emails" className="underline underline-offset-4">
            local inbox
          </Link>
          .
        </p>
      )}
    </Alert>
  );
}

export function SignUpForm() {
  const [sentTo, setSentTo] = useState<string>();
  const { form, errors, formError, pending } = useAuthForm(
    signUpSchema,
    // Without a password, because it's chosen from the emailed link.
    (body) => authClient.$fetch('/sign-up/email', { method: 'POST', body }),
    ({ email }) => setSentTo(email),
  );
  if (sentTo) {
    return <CheckInbox>{`We sent a link to ${sentTo}. Open it to choose a password.`}</CheckInbox>;
  }
  return (
    <form {...form} className={formClass}>
      <FormError>{formError}</FormError>
      <Field label="Name" name="name" autoComplete="name" error={errors.name} />
      <Field label="Email" name="email" type="email" autoComplete="email" error={errors.email} />
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? 'Creating account…' : 'Create account'}
      </Button>
    </form>
  );
}

export function SignInForm() {
  const { form, errors, formError, pending } = useAuthForm(
    signInSchema,
    (values) => authClient.signIn.email(values),
    // A full page load, so nothing from before sign-in stays in memory.
    () => {
      const next = new URLSearchParams(window.location.search).get('next');
      window.location.assign(safeReturnPath(next));
    },
  );
  return (
    <form {...form} className={formClass}>
      <FormError>{formError}</FormError>
      <Field label="Email" name="email" type="email" autoComplete="email" error={errors.email} />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        error={errors.password}
      />
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? 'Signing in…' : 'Sign in'}
      </Button>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [sentTo, setSentTo] = useState<string>();
  const { form, errors, formError, pending } = useAuthForm(
    forgotPasswordSchema,
    ({ email }) => authClient.requestPasswordReset({ email, redirectTo: '/reset-password' }),
    ({ email }) => setSentTo(email),
  );
  if (sentTo) {
    return (
      <CheckInbox>{`If ${sentTo} has an account, we sent it a link to reset the password.`}</CheckInbox>
    );
  }
  return (
    <form {...form} className={formClass}>
      <FormError>{formError}</FormError>
      <Field label="Email" name="email" type="email" autoComplete="email" error={errors.email} />
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? 'Sending…' : 'Send reset link'}
      </Button>
    </form>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const { form, errors, formError, pending } = useAuthForm(
    resetPasswordSchema,
    ({ newPassword }) => authClient.resetPassword({ newPassword, token }),
    () => window.location.assign('/sign-in?reset=1'),
  );
  return (
    <form {...form} className={formClass}>
      <FormError>{formError}</FormError>
      <Field
        label="Password"
        hint="Use 12 characters or more."
        name="newPassword"
        type="password"
        autoComplete="new-password"
        error={errors.newPassword}
      />
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? 'Saving…' : 'Save password'}
      </Button>
    </form>
  );
}

export function ChangePasswordForm() {
  const [version, setVersion] = useState(0);
  const { form, errors, formError, pending } = useAuthForm(
    changePasswordSchema,
    (values) => authClient.changePassword({ ...values, revokeOtherSessions: true }),
    () => setVersion((current) => current + 1),
  );
  return (
    <form key={version} {...form} className={formClass}>
      <FormError>{formError}</FormError>
      {version > 0 && (
        <Alert role="status">Password changed. Your other devices are signed out.</Alert>
      )}
      <Field
        label="Current password"
        name="currentPassword"
        type="password"
        autoComplete="current-password"
        error={errors.currentPassword}
      />
      <Field
        label="New password"
        hint="Use 12 characters or more."
        name="newPassword"
        type="password"
        autoComplete="new-password"
        error={errors.newPassword}
      />
      <Button type="submit" disabled={pending}>
        {pending ? 'Saving…' : 'Change password'}
      </Button>
    </form>
  );
}

export function SignOutButton() {
  const [pending, setPending] = useState(false);
  return (
    <Button
      variant="ghost"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        const { error } = await authClient.signOut();
        // A full page load, so nothing from this account stays in memory.
        if (error) setPending(false);
        else window.location.assign('/');
      }}
    >
      Sign out
    </Button>
  );
}

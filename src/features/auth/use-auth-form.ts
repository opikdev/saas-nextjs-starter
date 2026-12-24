'use client';

import { type FormEvent, useState } from 'react';
import type { z } from 'zod/mini';

type Result = {
  error: { status: number; message?: string | undefined; code?: string | undefined } | null;
};

const fallback = 'Something went wrong. Try again.';

export function useAuthForm<Values extends Record<string, string>>(
  schema: z.ZodMiniType<Values>,
  submit: (values: Values) => Promise<Result>,
  onSuccess: (values: Values) => void,
) {
  const [pending, setPending] = useState(false);
  const [formError, setFormError] = useState<string>();
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setFormError(undefined);
    const parsed = schema.safeParse(Object.fromEntries(new FormData(form)));
    if (!parsed.success) {
      const found = Object.fromEntries(
        parsed.error.issues.toReversed().map((issue) => [String(issue.path[0]), issue.message]),
      );
      setErrors(found);
      const first = [...form.elements].find((field) => (field as HTMLInputElement).name in found);
      (first as HTMLInputElement | undefined)?.focus();
      return;
    }
    setErrors({});
    setPending(true);
    try {
      const { error } = await submit(parsed.data);
      if (!error) onSuccess(parsed.data);
      else if (error.status === 429) {
        const locked = error.code === 'TOO_MANY_ATTEMPTS' && error.message;
        setFormError(locked || 'Too many attempts. Wait a minute, then try again.');
      } else setFormError(error.status < 500 && error.message ? error.message : fallback);
    } catch {
      setFormError(fallback);
    } finally {
      setPending(false);
    }
  }

  // method="post" keeps passwords out of the URL if someone submits before the page is interactive.
  return {
    form: { onSubmit, noValidate: true, method: 'post' as const },
    errors,
    formError,
    pending,
  };
}

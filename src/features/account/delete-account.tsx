'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import { FormField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { type DeleteAccountState, deleteAccount } from './actions';

export function DeleteAccount() {
  const [state, submit, pending] = useActionState(deleteAccount, {});
  const [seen, setSeen] = useState<DeleteAccountState>();
  const field = useRef<HTMLInputElement>(null);
  const message = state === seen ? undefined : state.message;

  // Next.js keeps a page's state after you leave it. This stops an old message from showing again.
  useEffect(() => () => setSeen(state), [state]);

  useEffect(() => {
    // A full page load, so nothing from this account stays in memory.
    if (state.deleted) window.location.assign('/');
    // Screen readers then read the message together with the field.
    else if (message) field.current?.focus();
  }, [state, message]);

  return (
    <form action={submit} className="space-y-5">
      <p>
        This deletes your account, and every team that only you are in, with everything in it and
        its subscription. You can’t undo it.
      </p>
      <FormField label="Password to confirm" error={message}>
        {(props) => (
          <Input
            ref={field}
            name="password"
            type="password"
            autoComplete="current-password"
            {...props}
          />
        )}
      </FormField>
      <Button type="submit" variant="destructive" disabled={pending || state.deleted}>
        {pending ? 'Deleting…' : 'Delete account'}
      </Button>
    </form>
  );
}

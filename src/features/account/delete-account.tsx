'use client';

import { useActionState, useEffect } from 'react';
import { FormField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { deleteAccount } from './actions';

export function DeleteAccount() {
  const [state, submit, pending] = useActionState(deleteAccount, {});
  useEffect(() => {
    // A full page load, so nothing from this account stays in memory.
    if (state.deleted) window.location.assign('/');
  }, [state]);
  return (
    <form action={submit} className="space-y-5">
      <p>
        This deletes your account, and every team that only you are in, with everything in it and
        its subscription. You can’t undo it.
      </p>
      <FormField label="Password to confirm" error={state.message}>
        {(props) => (
          <Input name="password" type="password" autoComplete="current-password" {...props} />
        )}
      </FormField>
      <Button type="submit" variant="destructive" disabled={pending || state.deleted}>
        {pending ? 'Deleting…' : 'Delete account'}
      </Button>
    </form>
  );
}

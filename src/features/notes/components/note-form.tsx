'use client';

import { useActionState, useEffect, useState } from 'react';
import { FormField } from '@/components/form-field';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import type { NoteFormState } from '../actions';
import type { NoteInput } from '../schema';

interface NoteFormProps {
  action: (state: NoteFormState, form: FormData) => Promise<NoteFormState>;
  submitLabel: string;
  savedMessage: string;
  note?: NoteInput;
}

export function NoteForm({ action, submitLabel, savedMessage, note }: NoteFormProps) {
  const [state, submit, pending] = useActionState(action, {});
  const [seen, setSeen] = useState<NoteFormState>();
  const values = state.values ?? note;

  // Next.js keeps a page's state after you leave it. This stops an old message from showing again.
  useEffect(() => () => setSeen(state), [state]);

  return (
    <form action={submit} className="space-y-5">
      {state.message && <Alert variant="destructive">{state.message}</Alert>}
      <FormField label="Title" error={state.errors?.title}>
        {(props) => (
          <Input name="title" autoComplete="off" defaultValue={values?.title} {...props} />
        )}
      </FormField>
      <FormField label="Note" error={state.errors?.body}>
        {(props) => (
          <Textarea name="body" className="min-h-28" defaultValue={values?.body} {...props} />
        )}
      </FormField>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? 'Saving…' : submitLabel}
        </Button>
        <p role="status" className="text-sm text-muted-foreground">
          {state.saved && state !== seen && !pending ? savedMessage : ''}
        </p>
      </div>
    </form>
  );
}

'use client';

import { type ComponentProps, useActionState, useEffect, useState } from 'react';
import { FormField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { createTeam, type FormState, invite, renameTeam } from '../actions';

interface OneFieldFormProps {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  label: string;
  submitLabel: string;
  input: ComponentProps<'input'>;
}

function OneFieldForm({ action, label, submitLabel, input }: OneFieldFormProps) {
  const [state, submit, pending] = useActionState(action, {});
  const [seen, setSeen] = useState<FormState>();
  // Next.js keeps a page's state after you leave it. This stops an old message from showing again.
  useEffect(() => () => setSeen(state), [state]);
  return (
    <form action={submit} noValidate className="space-y-4">
      <FormField label={label} error={state.error}>
        {(props) => (
          <Input {...input} {...props} defaultValue={state.value ?? input.defaultValue} />
        )}
      </FormField>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? 'Saving…' : submitLabel}
        </Button>
        <p role="status" className="min-w-0 text-sm break-words text-muted-foreground">
          {state !== seen && !pending ? state.done : ''}
        </p>
      </div>
    </form>
  );
}

export function CreateTeamForm({ suggestion }: { suggestion?: string }) {
  return (
    <OneFieldForm
      action={createTeam}
      label="Team name"
      submitLabel="Create team"
      input={{ name: 'name', autoComplete: 'organization', defaultValue: suggestion }}
    />
  );
}

export function RenameTeamForm({ team, name }: { team: string; name: string }) {
  return (
    <OneFieldForm
      action={renameTeam.bind(null, team)}
      label="Team name"
      submitLabel="Save name"
      input={{ name: 'name', autoComplete: 'off', defaultValue: name }}
    />
  );
}

export function InviteForm({ team }: { team: string }) {
  return (
    <OneFieldForm
      action={invite.bind(null, team)}
      label="Email"
      submitLabel="Send invitation"
      input={{ name: 'email', type: 'email', autoComplete: 'off' }}
    />
  );
}

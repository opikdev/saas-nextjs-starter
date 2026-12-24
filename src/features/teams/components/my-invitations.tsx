'use client';

import { useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { answerInvitation } from '../actions';

export function MyInvitations(props: { invitations: { id: string; teamName: string }[] }) {
  const [pending, startTransition] = useTransition();
  const answer = (id: string, accept: boolean) =>
    startTransition(() => answerInvitation(id, accept));
  return (
    <ul className="divide-y divide-border border-y border-border">
      {props.invitations.map(({ id, teamName }) => (
        <li key={id} className="flex flex-wrap items-center justify-between gap-3 py-4">
          <p className="min-w-0 font-medium break-words">{teamName}</p>
          <div className="flex gap-2">
            <Button
              disabled={pending}
              aria-label={`Join ${teamName}`}
              onClick={() => answer(id, true)}
            >
              Join
            </Button>
            <Button
              variant="outline"
              disabled={pending}
              aria-label={`Decline ${teamName}`}
              onClick={() => answer(id, false)}
            >
              Decline
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
}

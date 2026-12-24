'use client';

import { ConfirmButton } from '@/components/confirm-button';
import { deleteTeam, leaveTeam } from '../actions';

export function LeaveTeam({ team, name }: { team: string; name: string }) {
  return (
    <ConfirmButton
      label="Leave team"
      title={`Leave ${name}?`}
      description="You lose access to everything in it. An owner can invite you again."
      cancelLabel="Stay"
      action={leaveTeam.bind(null, team)}
    />
  );
}

export function DeleteTeam({ team, name }: { team: string; name: string }) {
  return (
    <ConfirmButton
      label="Delete team"
      title={`Delete ${name}?`}
      description="Everything in it is deleted for good, everyone loses access, and its subscription ends now. You can’t undo this."
      cancelLabel="Keep team"
      action={deleteTeam.bind(null, team)}
    />
  );
}

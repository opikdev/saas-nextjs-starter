'use client';

import { useState, useTransition } from 'react';
import { ConfirmButton } from '@/components/confirm-button';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { cancelInvitation, removeMember, setRole } from '../actions';

interface Member {
  id: string;
  name: string;
  email: string;
  role: 'owner' | 'member';
}

function RoleButton({ team, member }: { team: string; member: Member }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const next = member.role === 'owner' ? 'member' : 'owner';
  return (
    <>
      {error && <Alert variant="destructive">{error}</Alert>}
      <Button
        variant="outline"
        disabled={pending}
        aria-label={`Make ${member.name} ${next === 'owner' ? 'an owner' : 'a member'}`}
        onClick={() =>
          startTransition(async () => setError((await setRole(team, member.id, next)).error))
        }
      >
        {next === 'owner' ? 'Make owner' : 'Make member'}
      </Button>
    </>
  );
}

export function MemberList(props: {
  team: string;
  members: Member[];
  you: string;
  manage: boolean;
}) {
  const { team, members, you, manage } = props;
  return (
    <ul className="divide-y divide-border border-y border-border">
      {members.map((member) => (
        <li key={member.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div className="min-w-0">
            <p className="font-medium break-words">
              {member.name}
              {member.id === you && ' (you)'}
            </p>
            <p className="text-sm break-words text-muted-foreground">
              {`${member.email} · ${member.role === 'owner' ? 'Owner' : 'Member'}`}
            </p>
          </div>
          {manage && member.id !== you && (
            <div className="flex flex-wrap items-center gap-2">
              <RoleButton team={team} member={member} />
              <ConfirmButton
                label="Remove"
                accessibleName={`Remove ${member.name}`}
                title={`Remove ${member.name}?`}
                description="They lose access to this team right away."
                cancelLabel="Keep in team"
                action={removeMember.bind(null, team, member.id)}
              />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

export function InvitationList(props: {
  team: string;
  invitations: { id: string; email: string }[];
}) {
  const [pending, startTransition] = useTransition();
  if (props.invitations.length === 0) return null;
  return (
    <ul className="divide-y divide-border border-y border-border">
      {props.invitations.map(({ id, email }) => (
        <li key={id} className="flex flex-wrap items-center justify-between gap-3 py-4">
          <p className="min-w-0 break-words">{`${email} · Invited`}</p>
          <Button
            variant="outline"
            disabled={pending}
            aria-label={`Cancel the invitation for ${email}`}
            onClick={() => startTransition(() => cancelInvitation(props.team, id))}
          >
            Cancel
          </Button>
        </li>
      ))}
    </ul>
  );
}

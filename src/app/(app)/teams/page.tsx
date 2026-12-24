import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { PageHeading } from '@/components/page-heading';
import { requireUser } from '@/features/auth/user';
import { CreateTeamForm } from '@/features/teams/components/forms';
import { MyInvitations } from '@/features/teams/components/my-invitations';
import { listMyInvitations, listTeams } from '@/features/teams/data';

export const metadata: Metadata = { title: 'Your teams' };

async function Teams() {
  const user = await requireUser();
  const [teams, invitations] = await Promise.all([listTeams(), listMyInvitations()]);
  return (
    <>
      {invitations.length > 0 && (
        <section aria-labelledby="invitations-heading" className="space-y-4">
          <h2 id="invitations-heading" className="text-lg font-semibold">
            Invitations
          </h2>
          <MyInvitations invitations={invitations} />
        </section>
      )}
      {teams.length > 0 && (
        <ul className="divide-y divide-border border-y border-border">
          {teams.map((team) => (
            <li key={team.id} className="py-4">
              <Link
                href={`/t/${team.id}/notes`}
                className="font-medium break-words text-primary underline-offset-4 hover:underline"
              >
                {team.name}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <section aria-labelledby="create-heading" className="max-w-sm space-y-5">
        <h2 id="create-heading" className="text-lg font-semibold">
          {teams.length > 0 ? 'Create another team' : 'Create your team'}
        </h2>
        <CreateTeamForm
          {...(teams.length === 0 && { suggestion: `${user.name.slice(0, 50)}’s team` })}
        />
      </section>
    </>
  );
}

export default function TeamsPage() {
  return (
    <>
      <PageHeading>Your teams</PageHeading>
      <Suspense fallback={<p role="status">Loading your teams…</p>}>
        <Teams />
      </Suspense>
    </>
  );
}

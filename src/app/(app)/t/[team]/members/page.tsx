import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PageHeading } from '@/components/page-heading';
import { InviteForm, RenameTeamForm } from '@/features/teams/components/forms';
import { DeleteTeam, LeaveTeam } from '@/features/teams/components/leave-or-delete';
import { InvitationList, MemberList } from '@/features/teams/components/member-list';
import { listInvitations, listMembers } from '@/features/teams/data';
import { requireMember } from '@/features/teams/member';

export const metadata: Metadata = { title: 'Members' };

async function Members({ params }: Pick<PageProps<'/t/[team]/members'>, 'params'>) {
  const { team, user, isOwner } = await requireMember((await params).team);
  const members = await listMembers(team.id);
  return (
    <>
      <MemberList team={team.id} members={members} you={user.id} manage={isOwner} />
      {isOwner && (
        <>
          <section aria-labelledby="invite-heading" className="space-y-5">
            <h2 id="invite-heading" className="text-lg font-semibold">
              Invite someone
            </h2>
            <InviteForm team={team.id} />
            <InvitationList team={team.id} invitations={await listInvitations(team.id)} />
          </section>
          <section aria-labelledby="name-heading" className="space-y-5">
            <h2 id="name-heading" className="text-lg font-semibold">
              Rename the team
            </h2>
            <RenameTeamForm team={team.id} name={team.name} />
          </section>
        </>
      )}
      <section aria-labelledby="leave-heading" className="space-y-5">
        <h2 id="leave-heading" className="text-lg font-semibold">
          {isOwner ? 'Leave or delete' : 'Leave'}
        </h2>
        <div className="flex flex-wrap gap-3">
          <LeaveTeam team={team.id} name={team.name} />
          {isOwner && <DeleteTeam team={team.id} name={team.name} />}
        </div>
      </section>
    </>
  );
}

export default function MembersPage({ params }: PageProps<'/t/[team]/members'>) {
  return (
    <>
      <PageHeading>Members</PageHeading>
      <Suspense fallback={<p role="status">Loading the members…</p>}>
        <Members params={params} />
      </Suspense>
    </>
  );
}

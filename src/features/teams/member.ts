import 'server-only';
import { and, eq } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { z } from 'zod';
import { getDb } from '@/db/client';
import { members, teams } from '@/db/schema';
import { requireUser, type User } from '@/features/auth/user';
import { currentPlan, type PlanId } from '@/lib/plans';

export interface Membership {
  user: User;
  team: { id: string; name: string; plan: PlanId };
  isOwner: boolean;
}

// Every read and write of team data starts here. Someone outside the team gets the same answer as
// for a team that doesn't exist.
export const requireMember = cache(async (teamId: string): Promise<Membership> => {
  const user = await requireUser();
  if (!z.uuid().safeParse(teamId).success) notFound();
  const [found] = await getDb()
    .select({
      role: members.role,
      name: teams.name,
      status: teams.subscriptionStatus,
      plan: teams.subscriptionPlan,
    })
    .from(members)
    .innerJoin(teams, eq(teams.id, members.teamId))
    .where(and(eq(members.teamId, teamId), eq(members.userId, user.id)));
  if (!found) notFound();
  return {
    user,
    team: { id: teamId, name: found.name, plan: currentPlan(found.status, found.plan) },
    isOwner: found.role === 'owner',
  };
});

export async function requireOwner(teamId: string): Promise<Membership> {
  const membership = await requireMember(teamId);
  if (!membership.isOwner) notFound();
  return membership;
}

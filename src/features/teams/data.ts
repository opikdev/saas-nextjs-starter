import 'server-only';
import { and, asc, count, eq, gt, sql } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db/client';
import { invitations, members, teams, users } from '@/db/schema';
import { requireUser } from '@/features/auth/user';
import { appName } from '@/lib/app';
import { sendEmailLater } from '@/lib/email';
import { getEnv } from '@/lib/env';
import { countAttempt } from '@/lib/limit';
import { deleteCustomer } from '@/lib/stripe';
import { requireMember, requireOwner } from './member';

type Transaction = Parameters<Parameters<ReturnType<typeof getDb>['transaction']>[0]>[0];
export type Role = (typeof members.$inferSelect)['role'];
export type ChangeResult = 'done' | 'gone' | 'last-owner';
export type InviteResult = 'sent' | 'already-member' | 'already-invited' | 'too-many';

const isId = (id: string) => z.uuid().safeParse(id).success;
const notExpired = () => gt(invitations.expiresAt, sql`now()`);

export async function listTeams() {
  const user = await requireUser();
  return getDb()
    .select({ id: teams.id, name: teams.name })
    .from(members)
    .innerJoin(teams, eq(teams.id, members.teamId))
    .where(eq(members.userId, user.id))
    .orderBy(asc(teams.name), asc(teams.id));
}

// Shown to whoever confirmed the address, so an invitation needs no secret link that could leak.
export async function listMyInvitations() {
  const user = await requireUser();
  if (!user.emailVerified) return [];
  return getDb()
    .select({ id: invitations.id, teamName: teams.name })
    .from(invitations)
    .innerJoin(teams, eq(teams.id, invitations.teamId))
    .where(and(eq(invitations.email, user.email), notExpired()))
    .orderBy(asc(invitations.id));
}

export async function createTeam(name: string): Promise<string> {
  const user = await requireUser();
  return getDb().transaction(async (tx) => {
    const [team] = await tx.insert(teams).values({ name }).returning({ id: teams.id });
    if (!team) throw new Error('The team was not created');
    await tx.insert(members).values({ teamId: team.id, userId: user.id, role: 'owner' });
    return team.id;
  });
}

export async function renameTeam(teamId: string, name: string): Promise<void> {
  const { team } = await requireOwner(teamId);
  await getDb().update(teams).set({ name }).where(eq(teams.id, team.id));
}

export async function listMembers(teamId: string) {
  const { team } = await requireMember(teamId);
  return getDb()
    .select({ id: users.id, name: users.name, email: users.email, role: members.role })
    .from(members)
    .innerJoin(users, eq(users.id, members.userId))
    .where(eq(members.teamId, team.id))
    .orderBy(asc(users.name), asc(users.id));
}

export async function listInvitations(teamId: string) {
  const { team } = await requireOwner(teamId);
  return getDb()
    .select({ id: invitations.id, email: invitations.email })
    .from(invitations)
    .where(and(eq(invitations.teamId, team.id), notExpired()))
    .orderBy(asc(invitations.email));
}

export async function invite(teamId: string, email: string): Promise<InviteResult> {
  const { team, user } = await requireOwner(teamId);
  const db = getDb();
  const [member] = await db
    .select({ id: users.id })
    .from(members)
    .innerJoin(users, eq(users.id, members.userId))
    .where(and(eq(members.teamId, team.id), eq(users.email, email)));
  if (member) return 'already-member';
  // Per person, so nobody can use this app to send mail to strangers.
  if (!(await countAttempt(`invite:${user.id}`, { max: 30, minutes: 24 * 60 }))) return 'too-many';
  const expiresAt = sql`now() + interval '7 days'`;
  const saved = await db
    .insert(invitations)
    .values({ teamId: team.id, email, expiresAt })
    .onConflictDoUpdate({
      target: [invitations.teamId, invitations.email],
      set: { expiresAt },
      setWhere: sql`${invitations.expiresAt} <= now()`,
    })
    .returning({ id: invitations.id });
  if (saved.length === 0) return 'already-invited';
  sendEmailLater({
    to: email,
    subject: `Join a team on ${appName}`,
    text: `${user.name} (${user.email}) invited you to the team “${team.name}”. Sign in or create an account with this email address to answer. The invitation ends in 7 days.`,
    action: { label: 'See the invitation', url: `${getEnv().APP_URL}/teams` },
  });
  return 'sent';
}

export async function cancelInvitation(teamId: string, id: string): Promise<void> {
  const { team } = await requireOwner(teamId);
  if (!isId(id)) return;
  await getDb()
    .delete(invitations)
    .where(and(eq(invitations.id, id), eq(invitations.teamId, team.id)));
}

// Returns the team's ID, or nothing if the invitation is gone. Deleting it first means that two
// clicks can't both use it.
export async function answerInvitation(id: string, accept: boolean): Promise<string | undefined> {
  const user = await requireUser();
  if (!isId(id) || !user.emailVerified) return undefined;
  return getDb().transaction(async (tx) => {
    const [invitation] = await tx
      .delete(invitations)
      .where(and(eq(invitations.id, id), eq(invitations.email, user.email), notExpired()))
      .returning({ teamId: invitations.teamId });
    if (!invitation || !accept) return undefined;
    await tx
      .insert(members)
      .values({ teamId: invitation.teamId, userId: user.id, role: 'member' })
      .onConflictDoNothing();
    return invitation.teamId;
  });
}

class LastOwnerError extends Error {}

// Locks the team, so two owners who leave at the same moment can't leave it without one.
async function changeOwners(
  teamId: string,
  change: (tx: Transaction) => Promise<unknown[]>,
): Promise<ChangeResult> {
  try {
    return await getDb().transaction(async (tx) => {
      await tx
        .select({ id: teams.id })
        .from(teams)
        .where(eq(teams.id, teamId))
        .for('no key update');
      const changed = await change(tx);
      const [owners] = await tx
        .select({ count: count() })
        .from(members)
        .where(and(eq(members.teamId, teamId), eq(members.role, 'owner')));
      if (!owners?.count) throw new LastOwnerError();
      return changed.length > 0 ? 'done' : 'gone';
    });
  } catch (error) {
    if (error instanceof LastOwnerError) return 'last-owner';
    throw error;
  }
}

const removal = (teamId: string, userId: string) => (tx: Transaction) =>
  tx
    .delete(members)
    .where(and(eq(members.teamId, teamId), eq(members.userId, userId)))
    .returning({ userId: members.userId });

export async function setRole(teamId: string, userId: string, role: Role): Promise<ChangeResult> {
  const { team } = await requireOwner(teamId);
  if (!isId(userId)) return 'gone';
  return changeOwners(team.id, (tx) =>
    tx
      .update(members)
      .set({ role })
      .where(and(eq(members.teamId, team.id), eq(members.userId, userId)))
      .returning({ userId: members.userId }),
  );
}

export async function removeMember(teamId: string, userId: string): Promise<ChangeResult> {
  const { team } = await requireOwner(teamId);
  return isId(userId) ? changeOwners(team.id, removal(team.id, userId)) : 'gone';
}

export async function leaveTeam(teamId: string): Promise<ChangeResult> {
  const { team, user } = await requireMember(teamId);
  return changeOwners(team.id, removal(team.id, user.id));
}

// Stripe first. If the database fails after that, trying again finishes the job. The other way
// around, a deleted team could keep paying.
export async function deleteTeam(teamId: string): Promise<void> {
  const { team } = await requireOwner(teamId);
  await getDb().transaction(async (tx) => {
    const [row] = await tx
      .select({ customerId: teams.stripeCustomerId })
      .from(teams)
      .where(eq(teams.id, team.id))
      .for('update');
    await deleteCustomer(row?.customerId ?? null);
    await tx.delete(teams).where(eq(teams.id, team.id));
  });
}

import 'server-only';
import { and, count, eq, inArray } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { members, teams, users } from '@/db/schema';
import { checkPassword, requireUser } from '@/features/auth/user';
import { deleteCustomer } from '@/lib/stripe';

export type DeleteResult =
  | { deleted: true }
  | { error: 'wrong-password' | 'too-many' }
  | { error: 'last-owner'; team: string };

// Also deletes the teams that nobody else is in. Refuses while the person is the only owner of a
// team with other members, because nobody could manage it or its payments.
export async function deleteAccount(password: string): Promise<DeleteResult> {
  const user = await requireUser();
  const check = await checkPassword(user.email, password);
  if (check !== 'correct') return { error: check };

  return getDb().transaction(async (tx): Promise<DeleteResult> => {
    const mine = tx.select({ id: members.teamId }).from(members).where(eq(members.userId, user.id));
    // In one order, so two people who delete their accounts at once can't block each other.
    const locked = await tx
      .select({ id: teams.id, name: teams.name, customerId: teams.stripeCustomerId })
      .from(teams)
      .where(inArray(teams.id, mine))
      .orderBy(teams.id)
      .for('update');

    const alone: typeof locked = [];
    for (const team of locked) {
      const inTeam = eq(members.teamId, team.id);
      const [all] = await tx.select({ count: count() }).from(members).where(inTeam);
      if (all?.count === 1) {
        alone.push(team);
        continue;
      }
      const owners = await tx
        .select({ userId: members.userId })
        .from(members)
        .where(and(inTeam, eq(members.role, 'owner')));
      if (owners.length === 1 && owners[0]?.userId === user.id) {
        return { error: 'last-owner', team: team.name };
      }
    }
    for (const team of alone) {
      await deleteCustomer(team.customerId);
      await tx.delete(teams).where(eq(teams.id, team.id));
    }
    await tx.delete(users).where(eq(users.id, user.id));
    return { deleted: true };
  });
}

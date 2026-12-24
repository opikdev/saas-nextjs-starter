import 'server-only';
import { and, eq, lt, type SQL, sql } from 'drizzle-orm';
import type Stripe from 'stripe';
import { getDb } from '@/db/client';
import { teams } from '@/db/schema';
import { isPaidPlan, isPaidStatus } from '@/lib/plans';
import { getStripe, isMissing } from '@/lib/stripe';

type Database = Pick<ReturnType<typeof getDb>, 'update'>;
type Team = typeof teams.$inferSelect;

const date = (seconds: number | null | undefined) => (seconds ? new Date(seconds * 1000) : null);

export function subscriptionColumns(subscriptions: Stripe.Subscription[]) {
  const subscription =
    subscriptions.find(({ status }) => isPaidStatus(status)) ??
    subscriptions.toSorted((a, b) => b.created - a.created)[0];
  const item = subscription?.items.data[0];
  // On the price itself, so people who keep an older price keep their plan.
  const plan = item?.price.metadata.plan;
  if (subscription && isPaidStatus(subscription.status) && !isPaidPlan(plan)) {
    throw new Error(`Price ${item?.price.id} has no plan from src/lib/plans.ts in its metadata`);
  }
  const renewsAt = date(item?.current_period_end);
  return {
    subscriptionStatus: subscription?.status ?? null,
    subscriptionPlan: plan ?? null,
    renewsAt,
    // Stripe sets one or the other, depending on how the subscription was made.
    cancelsAt:
      date(subscription?.cancel_at) ?? (subscription?.cancel_at_period_end ? renewsAt : null),
  };
}

async function readSubscriptions(customer: string): Promise<Stripe.Subscription[]> {
  try {
    const { data } = await getStripe().subscriptions.list({ customer, status: 'all', limit: 100 });
    return data;
  } catch (error) {
    if (isMissing(error)) return [];
    throw error;
  }
}

// Reads the current state instead of trusting an event, which can arrive late, twice, or out of
// order. Each read takes a number first, and is saved only if no later one was. So nothing has to
// stay locked, and no database connection has to wait, while Stripe answers.
export async function syncTeam(db: Database, where: SQL): Promise<Team | undefined> {
  const [team] = await db
    .update(teams)
    .set({ syncStarted: sql`${teams.syncStarted} + 1` })
    .where(where)
    .returning();
  if (!team?.stripeCustomerId) return team;
  const columns = subscriptionColumns(await readSubscriptions(team.stripeCustomerId));
  await db
    .update(teams)
    .set({ ...columns, syncSaved: team.syncStarted })
    .where(
      and(
        eq(teams.id, team.id),
        eq(teams.stripeCustomerId, team.stripeCustomerId),
        lt(teams.syncSaved, team.syncStarted),
      ),
    );
  return { ...team, ...columns };
}

export async function syncCustomer(customerId: string): Promise<void> {
  await syncTeam(getDb(), eq(teams.stripeCustomerId, customerId));
}

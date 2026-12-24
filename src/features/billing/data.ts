import 'server-only';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { teams } from '@/db/schema';
import { requireMember, requireOwner } from '@/features/teams/member';
import { getEnv } from '@/lib/env';
import { countAttempt } from '@/lib/limit';
import { canSubscribe, currentPlan, lookupKey, type PaidPlanId } from '@/lib/plans';
import { getStripe, isMissing, paymentsEnabled } from '@/lib/stripe';
import { syncTeam } from './sync';

// Per team, so nobody can keep the app busy with requests to Stripe.
const limit = { max: 30, minutes: 10 };

const billingPage = (teamId: string) => `${getEnv().APP_URL}/t/${teamId}/billing`;

export async function getBilling(teamId: string) {
  const { team, isOwner } = await requireMember(teamId);
  const [row] = await getDb()
    .select({
      status: teams.subscriptionStatus,
      plan: teams.subscriptionPlan,
      renewsAt: teams.renewsAt,
      cancelsAt: teams.cancelsAt,
    })
    .from(teams)
    .where(eq(teams.id, team.id));
  if (!row) throw new Error(`Team ${team.id} disappeared`);
  return {
    ...row,
    plan: currentPlan(row.status, row.plan),
    hasHistory: row.status !== null,
    isOwner,
    enabled: paymentsEnabled(),
  };
}

// After checkout, so the page shows the new plan even if the webhook is late.
export async function refreshBilling(teamId: string): Promise<void> {
  const { team } = await requireMember(teamId);
  if (!(await countAttempt(`billing-return:${team.id}`, limit))) return;
  try {
    await syncTeam(getDb(), eq(teams.id, team.id));
  } catch (error) {
    // The webhook brings the same news, so the person still gets their page.
    console.error(`Refreshing the subscription of team ${team.id} failed:`, error);
  }
}

async function portalUrl(teamId: string, customer: string): Promise<string> {
  const stripe = getStripe();
  // The one that pnpm stripe:setup made. Without it, Stripe uses the one from its dashboard.
  const { data } = await stripe.billingPortal.configurations.list({ active: true, limit: 100 });
  const configuration = data.find(({ metadata }) => metadata?.app === 'saas')?.id;
  const session = await stripe.billingPortal.sessions.create({
    customer,
    return_url: `${getEnv().APP_URL}/api/billing/return?team=${teamId}`,
    ...(configuration && { configuration }),
  });
  return session.url;
}

export async function openPortal(teamId: string): Promise<string | undefined> {
  const { team } = await requireOwner(teamId);
  const [row] = await getDb()
    .select({ customerId: teams.stripeCustomerId })
    .from(teams)
    .where(eq(teams.id, team.id));
  return row?.customerId ? portalUrl(team.id, row.customerId) : undefined;
}

async function isCustomer(id: string): Promise<boolean> {
  try {
    return !(await getStripe().customers.retrieve(id)).deleted;
  } catch (error) {
    if (isMissing(error)) return false;
    throw error;
  }
}

// Returns the address to send the owner to. The team stays locked, so two clicks, or two owners,
// can't end up paying twice.
export async function startCheckout(teamId: string, plan: PaidPlanId): Promise<string> {
  const { team, user } = await requireOwner(teamId);
  const stripe = getStripe();
  if (!(await countAttempt(`checkout:${team.id}`, limit))) {
    throw new Error(`Team ${team.id} started too many checkouts`);
  }
  const customer = await ensureCustomer(team.id, user.email);
  return getDb().transaction(async (tx) => {
    await tx.select().from(teams).where(eq(teams.id, team.id)).for('no key update');

    // Before asking who pays. The other way around, someone could pay on an open page in between.
    const open = await stripe.checkout.sessions.list({ customer, status: 'open', limit: 100 });
    const closed = await Promise.allSettled(
      open.data.map(({ id }) => stripe.checkout.sessions.expire(id)),
    );
    const current = await syncTeam(tx, eq(teams.id, team.id));
    if (!canSubscribe(current?.subscriptionStatus ?? null)) return portalUrl(team.id, customer);
    const failed = closed.find((result) => result.status === 'rejected');
    if (failed) throw failed.reason;

    const { data } = await stripe.prices.list({ lookup_keys: [lookupKey(plan)], active: true });
    if (!data[0])
      throw new Error(`No "${lookupKey(plan)}" price in Stripe. Run pnpm stripe:setup.`);
    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer,
      line_items: [{ price: data[0].id, quantity: 1 }],
      success_url: `${getEnv().APP_URL}/api/billing/return?team=${team.id}`,
      cancel_url: billingPage(team.id),
    });
    if (!session.url) throw new Error('Stripe returned no checkout page');
    return session.url;
  });
}

// Makes a new customer if the old one was deleted in Stripe's dashboard.
async function ensureCustomer(teamId: string, email: string): Promise<string> {
  return getDb().transaction(async (tx) => {
    const [team] = await tx.select().from(teams).where(eq(teams.id, teamId)).for('no key update');
    if (!team) throw new Error(`Team ${teamId} disappeared`);
    if (team.stripeCustomerId && (await isCustomer(team.stripeCustomerId))) {
      return team.stripeCustomerId;
    }
    const customer = await getStripe().customers.create({
      email,
      name: team.name,
      metadata: { teamId },
    });
    await tx.update(teams).set({ stripeCustomerId: customer.id }).where(eq(teams.id, teamId));
    return customer.id;
  });
}

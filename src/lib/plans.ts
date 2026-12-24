// The only place prices and limits are set. Prices are in cents, per month. After changing one, run
// pnpm stripe:setup. To add a paid plan, add it here and to the pages that sell it.
export const currency = 'usd';

export const plans = {
  free: { name: 'Free', price: 0, maxNotes: 50 },
  pro: { name: 'Pro', price: 1200, maxNotes: Number.POSITIVE_INFINITY },
} as const;

export type PlanId = keyof typeof plans;
export type PaidPlanId = Exclude<PlanId, 'free'>;

// Stripe finds the current price by this name, so no price ID has to be copied into settings.
export const lookupKey = (plan: PaidPlanId) => `${plan}_monthly`;

const money = new Intl.NumberFormat('en', {
  style: 'currency',
  currency,
  trailingZeroDisplay: 'stripIfInteger',
});
export const formatPrice = (cents: number) => money.format(cents / 100);

export const isPaidPlan = (plan: unknown): plan is PaidPlanId =>
  typeof plan === 'string' && plan !== 'free' && Object.hasOwn(plans, plan);

// Past due counts as paid, because Stripe is still retrying the card.
const paidStatuses = ['active', 'trialing', 'past_due'];

export const isPaidStatus = (status: string | null): boolean =>
  status !== null && paidStatuses.includes(status);

// Anything else still exists in Stripe, so a second subscription would be charged on top of it.
const endedStatuses = ['canceled', 'incomplete', 'incomplete_expired'];

export const canSubscribe = (status: string | null): boolean =>
  status === null || endedStatuses.includes(status);

export const currentPlan = (status: string | null, plan: string | null): PlanId =>
  isPaidStatus(status) && isPaidPlan(plan) ? plan : 'free';

import type Stripe from 'stripe';
import { describe, expect, it } from 'vitest';
import { subscriptionColumns } from '@/features/billing/sync';
import { canSubscribe, currentPlan, formatPrice } from '@/lib/plans';

const subscription = (changes: object, plan = 'pro') =>
  ({
    status: 'active',
    created: 1,
    cancel_at: null,
    cancel_at_period_end: false,
    items: { data: [{ current_period_end: 2_000_000_000, price: { metadata: { plan } } }] },
    ...changes,
  }) as unknown as Stripe.Subscription;

describe('the current plan', () => {
  it.each([
    [null, null, 'free'],
    ['active', 'pro', 'pro'],
    ['trialing', 'pro', 'pro'],
    ['past_due', 'pro', 'pro'],
    ['unpaid', 'pro', 'free'],
    ['canceled', 'pro', 'free'],
    ['active', 'toString', 'free'],
  ])('is worked out from %s and %s', (status, plan, expected) => {
    expect(currentPlan(status, plan)).toBe(expected);
  });

  it('allows a new subscription only when no other one is left', () => {
    const statuses = [null, 'canceled', 'incomplete_expired', 'active', 'past_due', 'unpaid'];
    expect(statuses.map(canSubscribe)).toEqual([true, true, true, false, false, false]);
  });
});

describe('what is saved from Stripe', () => {
  it('prefers a paid subscription, then the newest', () => {
    const old = subscription({ status: 'canceled' });
    const newer = subscription({ status: 'incomplete_expired', created: 5 });
    expect(subscriptionColumns([newer, subscription({}), old]).subscriptionStatus).toBe('active');
    expect(subscriptionColumns([old, newer]).subscriptionStatus).toBe('incomplete_expired');
    expect(subscriptionColumns([]).subscriptionStatus).toBeNull();
  });

  it('reads both ways Stripe says that a subscription is canceled', () => {
    const atDate = subscriptionColumns([subscription({ cancel_at: 1_900_000_000 })]);
    expect(atDate.cancelsAt).toEqual(new Date(1_900_000_000_000));
    const atEnd = subscriptionColumns([subscription({ cancel_at_period_end: true })]);
    expect(atEnd.cancelsAt).toEqual(new Date(2_000_000_000_000));
  });

  it('refuses a price it doesn’t know, instead of giving a paying team the Free plan', () => {
    expect(() => subscriptionColumns([subscription({}, 'gold')])).toThrow('no plan');
  });
});

it('shows whole prices without cents', () => {
  expect([formatPrice(1200), formatPrice(950)]).toEqual(['$12', '$9.50']);
});

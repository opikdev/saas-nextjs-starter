import type Stripe from 'stripe';
import { syncCustomer } from '@/features/billing/sync';
import { getEnv } from '@/lib/env';
import { getStripe, paymentsEnabled } from '@/lib/stripe';

const isAboutSubscription = (type: string) =>
  type === 'checkout.session.completed' || type.startsWith('customer.subscription.');

export async function POST(request: Request) {
  const secret = getEnv().STRIPE_WEBHOOK_SECRET;
  if (!paymentsEnabled() || !secret) return new Response('Payments are off', { status: 404 });

  let event: Stripe.Event;
  try {
    const signature = request.headers.get('stripe-signature') ?? '';
    event = getStripe().webhooks.constructEvent(await request.text(), signature, secret);
  } catch {
    return new Response('Invalid signature', { status: 400 });
  }

  // A failure here answers 500, so Stripe sends the event again later.
  if (isAboutSubscription(event.type)) {
    const { customer } = event.data.object as { customer: string | { id: string } | null };
    if (customer) await syncCustomer(typeof customer === 'string' ? customer : customer.id);
  }
  return new Response('ok');
}

import 'server-only';
import Stripe from 'stripe';
import { getEnv } from './env';

let stripe: Stripe | undefined;

export const paymentsEnabled = () => getEnv().STRIPE_SECRET_KEY !== undefined;

export function getStripe(): Stripe {
  if (stripe) return stripe;
  const { STRIPE_SECRET_KEY: key, STRIPE_API_URL: url } = getEnv();
  if (!key) throw new Error('STRIPE_SECRET_KEY is not set');
  const server = url ? new URL(url) : undefined;
  stripe = new Stripe(key, {
    timeout: 10_000,
    maxNetworkRetries: 2,
    ...(server && { protocol: 'http', host: server.hostname, port: server.port }),
  });
  return stripe;
}

export const isMissing = (error: unknown): boolean =>
  error instanceof Stripe.errors.StripeError && error.code === 'resource_missing';

// Deleting the customer also ends its subscription at once, and removes the personal data.
export async function deleteCustomer(customerId: string | null): Promise<void> {
  if (!customerId) return;
  // Fails without a key, because the team would be gone while Stripe keeps charging for it.
  try {
    await getStripe().customers.del(customerId);
  } catch (error) {
    if (!isMissing(error)) throw error;
  }
}

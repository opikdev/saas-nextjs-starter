import Stripe from 'stripe';
import { currency, formatPrice, isPaidPlan, lookupKey, plans } from '../src/lib/plans.ts';

// Creates what the app needs in your Stripe account, from src/lib/plans.ts. Safe to run again.

const key = process.env.STRIPE_SECRET_KEY;
if (!key) {
  console.error(
    'Set STRIPE_SECRET_KEY in .env first. Find it on https://dashboard.stripe.com/apikeys',
  );
  process.exit(1);
}
const stripe = new Stripe(key);
console.log(/_live_/.test(key) ? 'Setting up your LIVE account' : 'Setting up your test account');

const sellable: { product: string; prices: string[] }[] = [];

for (const [plan, { name, price: amount }] of Object.entries(plans)) {
  if (!isPaidPlan(plan)) continue;
  const lookup = lookupKey(plan);
  const [current] = (await stripe.prices.list({ lookup_keys: [lookup], active: true })).data;
  const unchanged =
    current?.unit_amount === amount &&
    current.currency === currency &&
    current.metadata.plan === plan;
  let price = current;
  if (!unchanged) {
    const product = current
      ? { product: String(current.product) }
      : { product_data: { name, metadata: { plan } } };
    // Prices can't be edited. People who already pay keep their old one.
    price = await stripe.prices.create({
      ...product,
      currency,
      unit_amount: amount,
      recurring: { interval: 'month' },
      lookup_key: lookup,
      transfer_lookup_key: true,
      metadata: { plan },
    });
  }
  if (price) sellable.push({ product: String(price.product), prices: [price.id] });
  console.log(`${unchanged ? 'Kept' : 'Created'} ${name} at ${formatPrice(amount)} a month`);
}

const features = {
  customer_update: { enabled: true, allowed_updates: ['email', 'address', 'tax_id'] },
  invoice_history: { enabled: true },
  payment_method_update: { enabled: true },
  subscription_cancel: { enabled: true, mode: 'at_period_end' },
  ...(sellable.length > 1 && {
    subscription_update: { enabled: true, default_allowed_updates: ['price'], products: sellable },
  }),
} satisfies Stripe.BillingPortal.ConfigurationCreateParams.Features;

const portals = await stripe.billingPortal.configurations.list({ active: true, limit: 100 });
const portal = portals.data.find(({ metadata }) => metadata?.app === 'saas');
if (portal) await stripe.billingPortal.configurations.update(portal.id, { features });
else await stripe.billingPortal.configurations.create({ features, metadata: { app: 'saas' } });
console.log(`${portal ? 'Updated' : 'Created'} the billing portal`);

const app = process.env.APP_URL;
if (app?.startsWith('https://')) {
  const url = `${new URL(app).origin}/api/stripe/webhook`;
  const endpoints = await stripe.webhookEndpoints.list({ limit: 100 });
  if (endpoints.data.some((endpoint) => endpoint.url === url)) {
    console.log(`Kept the webhook to ${url}`);
  } else {
    const { secret } = await stripe.webhookEndpoints.create({
      url,
      enabled_events: [
        'checkout.session.completed',
        'customer.subscription.created',
        'customer.subscription.updated',
        'customer.subscription.deleted',
        'customer.subscription.paused',
        'customer.subscription.resumed',
      ],
    });
    console.log(`Created the webhook to ${url}. Stripe shows its secret only once:`);
    console.log(`STRIPE_WEBHOOK_SECRET=${secret}`);
  }
} else {
  console.log('To get webhooks on this machine, install the Stripe CLI and run:');
  console.log('  stripe listen --forward-to localhost:3000/api/stripe/webhook');
  console.log('Then copy the whsec_ secret it prints to STRIPE_WEBHOOK_SECRET in .env.');
}

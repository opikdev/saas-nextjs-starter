import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { dirname } from 'node:path';
import Stripe from 'stripe';
import { formatPrice, isPaidPlan, lookupKey, plans } from '../src/lib/plans.ts';

// A small stand-in for Stripe, for development and browser tests. It has the few endpoints the app
// uses, a checkout page, and a billing page, and it sends signed webhooks. No money moves.

export const fakeStripeKeys = { secretKey: 'sk_test_fake', webhookSecret: 'whsec_fake' };

const month = 30 * 24 * 60 * 60;
const now = () => Math.floor(Date.now() / 1000);
const newId = (prefix: string) => `${prefix}_fake_${randomUUID().replaceAll('-', '')}`;

interface Session {
  id: string;
  customer: string;
  plan: string;
  status: 'open' | 'complete' | 'expired';
  successUrl: string;
  cancelUrl: string;
}
interface Subscription {
  id: string;
  customer: string;
  plan: string;
  status: 'active' | 'past_due' | 'canceled';
  created: number;
  periodEnd: number;
  cancelAt: number | null;
}
interface Portal {
  id: string;
  customer: string;
  returnUrl: string;
}
interface State {
  customers: { id: string; email: string; name: string }[];
  sessions: Session[];
  subscriptions: Subscription[];
  portals: Portal[];
}

const prices = Object.entries(plans)
  .filter(([id]) => isPaidPlan(id))
  .map(([id, { price }]) => ({
    id: `price_fake_${id}`,
    object: 'price',
    unit_amount: price,
    lookup_key: isPaidPlan(id) ? lookupKey(id) : null,
    metadata: { plan: id },
  }));

const planOfPrice = (id: string | null) =>
  prices.find((price) => price.id === id)?.metadata.plan ?? 'pro';

const present = (subscription: Subscription) => ({
  id: subscription.id,
  object: 'subscription',
  customer: subscription.customer,
  status: subscription.status,
  created: subscription.created,
  cancel_at: subscription.cancelAt,
  cancel_at_period_end: false,
  items: {
    data: [
      {
        current_period_end: subscription.periodEnd,
        price: prices.find(({ metadata }) => metadata.plan === subscription.plan),
      },
    ],
  },
});

const escapeHtml = (text: string) =>
  text.replace(/[&<>"]/g, (character) => `&#${character.charCodeAt(0)};`);

const page = (title: string, body: string) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>${title}</title><style>
:root{color-scheme:light dark}body{font:16px/1.5 system-ui;max-width:26rem;margin:10vh auto;padding:0 1rem}
button{font:inherit;width:100%;padding:.6rem;margin-top:.75rem;cursor:pointer}
</style></head><body><main><p>Pretend Stripe, for development. No money moves.</p><h1>${title}</h1>${body}</main></body></html>`;

const button = (action: string, label: string) =>
  `<form method="post"><button name="action" value="${action}">${label}</button></form>`;

const list = (data: unknown[]) => ({ object: 'list', data, has_more: false });

export async function startFakeStripe(options: {
  port?: number;
  file?: string;
  webhookUrl: () => string;
}) {
  const { file } = options;
  const saved = file && (await readFile(file, 'utf8').catch(() => undefined));
  const state: State = saved
    ? JSON.parse(saved)
    : { customers: [], sessions: [], subscriptions: [], portals: [] };

  async function save() {
    if (!file) return;
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify(state, null, 2));
  }

  async function sendWebhook(type: string, object: object) {
    const payload = JSON.stringify({ id: newId('evt'), object: 'event', type, data: { object } });
    const signature = Stripe.webhooks.generateTestHeaderString({
      payload,
      secret: fakeStripeKeys.webhookSecret,
    });
    await fetch(options.webhookUrl(), {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'stripe-signature': signature },
      body: payload,
    })
      .then((response) => {
        if (!response.ok) console.error(`Pretend Stripe: ${type} was answered ${response.status}`);
      })
      .catch((error) => console.error(`Pretend Stripe: ${type} was not delivered:`, error.message));
  }

  async function api(method: string, path: string, form: URLSearchParams, url: URL) {
    const [, resource = '', id = '', action = ''] = path.split('/');
    const customer = url.searchParams.get('customer');
    if (path === '/customers' && method === 'POST') {
      const created = {
        id: newId('cus'),
        email: form.get('email') ?? '',
        name: form.get('name') ?? '',
      };
      state.customers.push(created);
      return { ...created, object: 'customer' };
    }
    const about = customer ?? form.get('customer') ?? (resource === 'customers' ? id : '');
    if (about && !state.customers.some((one) => one.id === about)) return undefined;
    if (resource === 'customers' && method === 'GET') return { id, object: 'customer' };
    if (resource === 'customers' && method === 'DELETE') {
      state.customers = state.customers.filter((one) => one.id !== id);
      state.subscriptions = state.subscriptions.filter((one) => one.customer !== id);
      state.sessions = state.sessions.filter((one) => one.customer !== id);
      return { id, object: 'customer', deleted: true };
    }
    if (path === '/prices') {
      return list(
        prices.filter((price) => price.lookup_key === url.searchParams.get('lookup_keys[0]')),
      );
    }
    if (path === '/subscriptions') {
      return list(state.subscriptions.filter((one) => one.customer === customer).map(present));
    }
    if (path === '/checkout/sessions' && method === 'GET') {
      const status = url.searchParams.get('status');
      return list(
        state.sessions.filter((one) => one.customer === customer && one.status === status),
      );
    }
    if (path === '/checkout/sessions') {
      const session: Session = {
        id: newId('cs'),
        customer: form.get('customer') ?? '',
        plan: planOfPrice(form.get('line_items[0][price]')),
        status: 'open',
        successUrl: form.get('success_url') ?? '',
        cancelUrl: form.get('cancel_url') ?? '',
      };
      state.sessions.push(session);
      return { id: session.id, object: 'checkout.session', url: `${url.origin}/pay/${session.id}` };
    }
    if (resource === 'checkout' && action && path.endsWith('/expire')) {
      const session = state.sessions.find((one) => one.id === action);
      if (session?.status !== 'open') return undefined;
      session.status = 'expired';
      return { id: session.id, object: 'checkout.session', status: session.status };
    }
    if (path === '/billing_portal/configurations') return list([]);
    if (path === '/billing_portal/sessions') {
      const portal: Portal = {
        id: newId('bps'),
        customer: form.get('customer') ?? '',
        returnUrl: form.get('return_url') ?? '',
      };
      state.portals.push(portal);
      return {
        id: portal.id,
        object: 'billing_portal.session',
        url: `${url.origin}/portal/${portal.id}`,
      };
    }
    return undefined;
  }

  function payPage(id: string): string | undefined {
    const session = state.sessions.find((one) => one.id === id);
    const plan = session && isPaidPlan(session.plan) ? plans[session.plan] : undefined;
    if (!session || !plan) return undefined;
    if (session.status !== 'open')
      return page('This checkout has ended', '<p>Start again from the app.</p>');
    return page(
      `Subscribe to ${plan.name}`,
      `<p>${formatPrice(plan.price)} a month</p>${button('pay', 'Pay')}
      <p><a href="${escapeHtml(session.cancelUrl)}">Go back without paying</a></p>`,
    );
  }

  async function pay(id: string): Promise<string | undefined> {
    const session = state.sessions.find((one) => one.id === id);
    if (session?.status !== 'open') return undefined;
    session.status = 'complete';
    const subscription: Subscription = {
      id: newId('sub'),
      customer: session.customer,
      plan: session.plan,
      status: 'active',
      created: now(),
      periodEnd: now() + month,
      cancelAt: null,
    };
    state.subscriptions.push(subscription);
    await sendWebhook('customer.subscription.created', present(subscription));
    return session.successUrl;
  }

  const portalParts = (id: string) => {
    const portal = state.portals.find((one) => one.id === id);
    const subscription = state.subscriptions.findLast((one) => one.customer === portal?.customer);
    return portal && { portal, subscription };
  };

  function portalPage(id: string): string | undefined {
    const parts = portalParts(id);
    if (!parts) return undefined;
    const { portal, subscription } = parts;
    const buttons = {
      active: subscription?.cancelAt
        ? button('resume', 'Don’t cancel subscription')
        : button('cancel', 'Cancel subscription') + button('fail', 'Pretend a payment failed'),
      past_due:
        button('resume', 'Pay the failed payment') + button('end', 'Pretend all retries failed'),
      canceled: '<p>The subscription has ended.</p>',
    }[subscription?.status ?? 'canceled'];
    return page(
      'Your subscription',
      `${buttons}<p><a href="${escapeHtml(portal.returnUrl)}">Back to the app</a></p>`,
    );
  }

  async function changeSubscription(id: string, action: string | null) {
    const subscription = portalParts(id)?.subscription;
    if (!subscription) return;
    if (action === 'cancel') subscription.cancelAt = subscription.periodEnd;
    if (action === 'fail') subscription.status = 'past_due';
    if (action === 'end') subscription.status = 'canceled';
    if (action === 'resume') Object.assign(subscription, { status: 'active', cancelAt: null });
    const event = action === 'end' ? 'deleted' : 'updated';
    await sendWebhook(`customer.subscription.${event}`, present(subscription));
  }

  async function handle(request: IncomingMessage, response: ServerResponse) {
    const url = new URL(request.url ?? '/', `http://${request.headers.host}`);
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk);
    const form = new URLSearchParams(Buffer.concat(chunks).toString());
    const [, area, id = ''] = url.pathname.split('/');
    const isPost = request.method === 'POST';

    if (area === 'v1') {
      const body = await api(request.method ?? 'GET', url.pathname.slice(3), form, url);
      await save();
      const missing = {
        error: {
          type: 'invalid_request_error',
          code: 'resource_missing',
          message: `No such object: ${url}`,
        },
      };
      response.writeHead(body ? 200 : 404, { 'content-type': 'application/json' });
      response.end(JSON.stringify(body ?? missing));
      return;
    }
    let redirect: string | undefined;
    if (isPost && area === 'pay') redirect = await pay(id);
    if (isPost && area === 'portal') {
      await changeSubscription(id, form.get('action'));
      redirect = url.pathname;
    }
    if (isPost) await save();
    if (redirect) {
      response.writeHead(303, { location: redirect }).end();
      return;
    }
    const html = area === 'pay' ? payPage(id) : area === 'portal' ? portalPage(id) : undefined;
    response.writeHead(html ? 200 : 404, { 'content-type': 'text/html; charset=utf-8' });
    response.end(html ?? page('Not found', '<p>Start again from the app.</p>'));
  }

  const server = createServer((request, response) => {
    handle(request, response).catch((error) => {
      console.error('Pretend Stripe failed:', error);
      response.writeHead(500).end();
    });
  });
  await new Promise<void>((done, fail) => {
    server.once('error', fail);
    server.listen(options.port ?? 0, 'localhost', done);
  });
  return {
    url: `http://localhost:${(server.address() as AddressInfo).port}`,
    stop: () =>
      new Promise<void>((done) => {
        server.close(() => done());
        server.closeAllConnections();
      }),
  };
}

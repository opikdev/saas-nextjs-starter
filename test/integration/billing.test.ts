import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { eq } from 'drizzle-orm';
import { NextRequest } from 'next/server';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as returnFromStripe } from '@/app/api/billing/return/route';
import { POST as webhook } from '@/app/api/stripe/webhook/route';
import { getDb } from '@/db/client';
import { teams, users } from '@/db/schema';
import { deleteAccount } from '@/features/account/actions';
import * as actions from '@/features/billing/actions';
import * as data from '@/features/billing/data';
import { createNote } from '@/features/notes/data';
import { deleteTeam, setRole } from '@/features/teams/data';
import { getStripe, isMissing } from '@/lib/stripe';
import { fakeStripeKeys, startFakeStripe } from '../../scripts/fake-stripe.ts';
import { password } from '../helpers';
import { form, newPerson, newTeam, notFound, type Person } from '../people';

let cookie = '';
vi.mock('next/headers', () => ({ headers: async () => new Headers({ cookie }) }));
vi.mock('next/cache', () => ({ refresh: vi.fn() }));
vi.mock('@/lib/email', () => ({ sendEmailLater: vi.fn() }));

interface Delivery {
  type: string;
  body: string;
  signature: string;
}
let deliveries: Delivery[] = [];
// Holds every webhook, so each test decides when, and how often, it arrives.
const mailbox = createServer(async (request, response) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk);
  const body = Buffer.concat(chunks).toString();
  const signature = String(request.headers['stripe-signature']);
  deliveries.push({ type: JSON.parse(body).type, body, signature });
  response.end();
});
let stripe: Awaited<ReturnType<typeof startFakeStripe>>;

let ada: Person;
let bob: Person;
let team = '';

const deliver = ({ body, signature }: Pick<Delivery, 'body' | 'signature'>) =>
  webhook(
    new Request('http://localhost:3000/api/stripe/webhook', {
      method: 'POST',
      headers: { 'stripe-signature': signature },
      body,
    }),
  );

const press = (url: string, action: string) =>
  fetch(url, { method: 'POST', body: new URLSearchParams({ action }), redirect: 'manual' });

async function subscribe() {
  await press(await data.startCheckout(team, 'pro'), 'pay');
  return deliverAll();
}

async function deliverAll() {
  const [...pending] = deliveries;
  deliveries = [];
  for (const one of pending) expect((await deliver(one)).status).toBe(200);
  return pending;
}

async function inPortal(action: string) {
  const url = await data.openPortal(team);
  if (!url) throw new Error('No portal');
  await press(url, action);
}

const customerId = async () =>
  (await getDb().select().from(teams).where(eq(teams.id, team)))[0]?.stripeCustomerId ?? '';

beforeAll(async () => {
  await new Promise<void>((done) => mailbox.listen(0, 'localhost', done));
  const { port } = mailbox.address() as AddressInfo;
  stripe = await startFakeStripe({ webhookUrl: () => `http://localhost:${port}` });
  Object.assign(process.env, {
    STRIPE_SECRET_KEY: fakeStripeKeys.secretKey,
    STRIPE_WEBHOOK_SECRET: fakeStripeKeys.webhookSecret,
    STRIPE_API_URL: stripe.url,
  });
});

afterAll(async () => {
  await stripe.stop();
  mailbox.close();
});

beforeEach(async () => {
  deliveries = [];
  [ada, bob] = await Promise.all([newPerson(), newPerson()]);
  team = await newTeam(ada, bob);
  cookie = ada.cookie;
});

describe('a subscription', () => {
  it('starts at checkout, and is shown to the whole team', async () => {
    expect(await data.getBilling(team)).toMatchObject({ plan: 'free', hasHistory: false });
    await subscribe();
    cookie = bob.cookie;
    const billing = await data.getBilling(team);
    expect(billing).toMatchObject({
      plan: 'pro',
      status: 'active',
      isOwner: false,
      cancelsAt: null,
    });
    expect(billing.renewsAt?.getTime()).toBeGreaterThan(Date.now());
  });

  it('shows on return from checkout, before the webhook arrives', async () => {
    const paid = await press(await data.startCheckout(team, 'pro'), 'pay');
    const back = new NextRequest(paid.headers.get('location') ?? '');
    const response = await returnFromStripe(back);
    expect(response.headers.get('location')).toBe(`http://localhost:3000/t/${team}/billing`);
    expect((await data.getBilling(team)).plan).toBe('pro');
  });

  it('keeps the plan when canceled, until it ends', async () => {
    await subscribe();
    await inPortal('cancel');
    await deliverAll();
    const canceled = await data.getBilling(team);
    expect(canceled).toMatchObject({ plan: 'pro', cancelsAt: canceled.renewsAt });
    await inPortal('end');
    await deliverAll();
    expect(await data.getBilling(team)).toMatchObject({ plan: 'free', status: 'canceled' });
    expect(await data.startCheckout(team, 'pro')).toContain('/pay/');
  });

  it('keeps the plan while Stripe retries a failed payment', async () => {
    await subscribe();
    await inPortal('fail');
    await deliverAll();
    expect(await data.getBilling(team)).toMatchObject({ plan: 'pro', status: 'past_due' });
  });

  it('is never bought twice', async () => {
    const urls = await Promise.all([1, 2, 3].map(() => data.startCheckout(team, 'pro')));
    const open = await getStripe().checkout.sessions.list({
      customer: await customerId(),
      status: 'open',
    });
    expect(open.data).toHaveLength(1);
    const url = urls.find((one) => one.endsWith(open.data[0]?.id ?? 'none'));
    await press(url ?? '', 'pay');
    // Before any webhook, so only asking Stripe can tell.
    expect(await data.startCheckout(team, 'pro')).toContain('/portal/');
  });

  it('is never bought twice, even when someone pays while another checkout starts', async () => {
    const url = await data.startCheckout(team, 'pro');
    const { sessions } = getStripe().checkout;
    const list = sessions.list.bind(sessions);
    const spy = vi.spyOn(sessions, 'list').mockImplementation((async (params: object) => {
      const open = await list(params);
      await press(url, 'pay');
      return open;
    }) as never);
    expect(await data.startCheckout(team, 'pro')).toContain('/portal/');
    spy.mockRestore();
  });

  it('can start again after the customer was deleted in Stripe', async () => {
    await subscribe();
    const old = await customerId();
    await getStripe().customers.del(old);
    await data.refreshBilling(team);
    expect((await data.getBilling(team)).plan).toBe('free');
    await subscribe();
    expect(await customerId()).not.toBe(old);
    expect((await data.getBilling(team)).plan).toBe('pro');
  });

  it('limits how often a team can make the app call Stripe', async () => {
    const log = vi.spyOn(getStripe().subscriptions, 'list');
    await subscribe();
    log.mockClear();
    await Promise.all(Array.from({ length: 40 }, () => data.refreshBilling(team)));
    expect(log).toHaveBeenCalledTimes(30);
    log.mockRestore();
  });

  it('can only be changed by an owner', async () => {
    await subscribe();
    cookie = bob.cookie;
    await expect(actions.startCheckout(team, 'pro')).rejects.toThrow(notFound);
    await expect(actions.openPortal(team)).rejects.toThrow(notFound);
    cookie = (await newPerson()).cookie;
    await expect(data.getBilling(team)).rejects.toThrow(notFound);
    await expect(data.refreshBilling(team)).rejects.toThrow(notFound);
  });

  it('sends owners to Stripe’s pages, for plans that exist', async () => {
    expect(await actions.openPortal(team)).toBeUndefined();
    await expect(actions.startCheckout(team, 'free')).rejects.toThrow('No such plan');
    expect(await actions.startCheckout(team, 'pro')).toContain('/pay/');
    expect(await actions.openPortal(team)).toContain('/portal/');
  });
});

describe('webhooks', () => {
  it('give the same result when they arrive late, twice, or out of order', async () => {
    await press(await data.startCheckout(team, 'pro'), 'pay');
    await inPortal('cancel');
    await inPortal('end');
    const [created, updated, deleted] = deliveries;
    if (!created || !updated || !deleted) throw new Error('Expected three webhooks');
    for (const one of [deleted, created, updated, created]) {
      expect((await deliver(one)).status).toBe(200);
      expect((await data.getBilling(team)).plan).toBe('free');
    }
  });

  it('never let an older answer from Stripe replace a newer one', async () => {
    await subscribe();
    const { subscriptions } = getStripe();
    const list = subscriptions.list.bind(subscriptions);
    let answerSlowly = () => {};
    const slow = new Promise<void>((done) => {
      answerSlowly = done;
    });
    const spy = vi.spyOn(subscriptions, 'list').mockImplementationOnce((async (params: object) => {
      const old = await list(params as never);
      await slow;
      return old;
    }) as never);
    const late = data.refreshBilling(team);
    await vi.waitFor(() => expect(spy).toHaveBeenCalledOnce());

    await inPortal('end');
    await deliverAll();
    // Saving a note doesn't wait for Stripe either.
    expect(await createNote(team, { title: 'Meanwhile', body: '' })).toBe(true);
    answerSlowly();
    await late;
    expect((await data.getBilling(team)).plan).toBe('free');
    spy.mockRestore();
  });

  it('are refused without a valid signature', async () => {
    const [created] = await subscribe();
    if (!created) throw new Error('Expected a webhook');
    const forged = { ...created, body: created.body.replace('active', 'paused') };
    expect((await deliver(forged)).status).toBe(400);
    expect((await deliver({ ...created, signature: '' })).status).toBe(400);
  });

  it('fail when Stripe can’t be read, so that Stripe sends them again', async () => {
    await press(await data.startCheckout(team, 'pro'), 'pay');
    const [created] = deliveries;
    if (!created) throw new Error('Expected a webhook');
    const list = vi.spyOn(getStripe().subscriptions, 'list').mockRejectedValue(new Error('Down'));
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(deliver(created)).rejects.toThrow('Down');
    await data.refreshBilling(team);
    expect(log).toHaveBeenCalledOnce();
    list.mockRestore();
    log.mockRestore();
    expect((await deliver(created)).status).toBe(200);
    expect((await data.getBilling(team)).plan).toBe('pro');
  });
});

describe('deleting', () => {
  const isGone = (customer: string) =>
    getStripe()
      .customers.retrieve(customer)
      .then(({ deleted }) => deleted === true, isMissing);

  it('a team ends its subscription', async () => {
    await subscribe();
    const customer = await customerId();
    expect(await isGone(customer)).toBe(false);
    await deleteTeam(team);
    expect(await isGone(customer)).toBe(true);
  });

  it('a team works again after Stripe answered but the database didn’t', async () => {
    await subscribe();
    await getStripe().customers.del(await customerId());
    await deleteTeam(team);
    expect(await getDb().select().from(teams).where(eq(teams.id, team))).toEqual([]);
  });

  it('a team is refused while Stripe is down, so nobody keeps paying for it', async () => {
    await subscribe();
    const del = vi.spyOn(getStripe().customers, 'del').mockRejectedValue(new Error('Down'));
    await expect(deleteTeam(team)).rejects.toThrow('Down');
    del.mockRestore();
    expect((await data.getBilling(team)).plan).toBe('pro');
  });

  it('an account needs the password, and another owner for shared teams', async () => {
    expect((await deleteAccount({}, form({}))).message).toBe('Enter your password.');
    expect((await deleteAccount({}, form({ password: 'wrong-password' }))).message).toBe(
      'That password is wrong.',
    );
    expect((await deleteAccount({}, form({ password }))).message).toContain('only owner of “Crew”');
    expect((await data.getBilling(team)).plan).toBe('free');
  });

  it('an account ends the subscriptions of teams nobody else is in', async () => {
    const shared = team;
    await setRole(shared, bob.id, 'owner');
    team = await newTeam(ada);
    await subscribe();
    const customer = await customerId();

    expect(await deleteAccount({}, form({ password }))).toEqual({ deleted: true });
    expect(await isGone(customer)).toBe(true);
    expect(await getDb().select().from(teams).where(eq(teams.id, team))).toEqual([]);
    expect(await getDb().select().from(users).where(eq(users.id, ada.id))).toEqual([]);
    cookie = bob.cookie;
    expect((await data.getBilling(shared)).isOwner).toBe(true);
  });

  it('an account limits password guesses', async () => {
    const guess = () => deleteAccount({}, form({ password: 'wrong-password' }));
    for (let index = 0; index < 10; index += 1) await guess();
    expect((await guess()).message).toContain('Too many attempts');
    expect((await deleteAccount({}, form({ password }))).message).toContain('Too many attempts');
  });
});

import { eq } from 'drizzle-orm';
import { expect, it, vi } from 'vitest';
import { POST as webhook } from '@/app/api/stripe/webhook/route';
import { getDb } from '@/db/client';
import { teams } from '@/db/schema';
import { getBilling } from '@/features/billing/data';
import { deleteTeam } from '@/features/teams/data';
import { newPerson, newTeam } from '../people';

let cookie = '';
vi.mock('next/headers', () => ({ headers: async () => new Headers({ cookie }) }));
vi.mock('@/lib/email', () => ({ sendEmailLater: vi.fn() }));

it('without Stripe settings, turns payments off, but never forgets a team that pays', async () => {
  const owner = await newPerson();
  cookie = owner.cookie;
  const team = await newTeam(owner);
  expect(await getBilling(team)).toMatchObject({ enabled: false, plan: 'free' });
  const request = new Request('http://localhost:3000/api/stripe/webhook', { method: 'POST' });
  expect((await webhook(request)).status).toBe(404);

  const paying = eq(teams.id, team);
  await getDb().update(teams).set({ stripeCustomerId: 'cus_paying' }).where(paying);
  await expect(deleteTeam(team)).rejects.toThrow('STRIPE_SECRET_KEY');
  await getDb().update(teams).set({ stripeCustomerId: null }).where(paying);
  await deleteTeam(team);
  expect(await getDb().select().from(teams).where(paying)).toEqual([]);
});

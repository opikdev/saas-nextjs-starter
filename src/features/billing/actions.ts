'use server';

import { isPaidPlan } from '@/lib/plans';
import * as data from './data';

// Both return an address on Stripe for the browser to open. redirect() would make Next.js fetch it
// first, which the Content Security Policy blocks.

export async function startCheckout(teamId: string, plan: string): Promise<string> {
  if (!isPaidPlan(plan)) throw new Error('No such plan');
  return data.startCheckout(String(teamId), plan);
}

export async function openPortal(teamId: string): Promise<string | undefined> {
  return data.openPortal(String(teamId));
}

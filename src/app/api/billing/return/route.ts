import { type NextRequest, NextResponse } from 'next/server';
import { refreshBilling } from '@/features/billing/data';
import { getEnv } from '@/lib/env';

// Stripe sends people here after checkout and from the billing portal.
export async function GET(request: NextRequest) {
  const teamId = request.nextUrl.searchParams.get('team') ?? '';
  await refreshBilling(teamId);
  return NextResponse.redirect(new URL(`/t/${teamId}/billing`, getEnv().APP_URL), 303);
}

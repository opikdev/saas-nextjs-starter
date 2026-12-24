import { NextResponse } from 'next/server';
import { listMyInvitations, listTeams } from '@/features/teams/data';
import { getEnv } from '@/lib/env';

// Where people land after signing in.
export async function GET() {
  const [teams, invitations] = await Promise.all([listTeams(), listMyInvitations()]);
  const [first] = teams;
  const path =
    first && teams.length === 1 && !invitations.length ? `/t/${first.id}/notes` : '/teams';
  return NextResponse.redirect(new URL(path, getEnv().APP_URL), 303);
}

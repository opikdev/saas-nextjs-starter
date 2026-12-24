import { eq } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { members, teams, users } from '@/db/schema';
import { signIn, signUp } from './helpers';

export interface Person {
  id: string;
  email: string;
  cookie: string;
}

export async function newPerson(): Promise<Person> {
  const email = await signUp();
  const cookie = await signIn(email);
  const [user] = await getDb().select({ id: users.id }).from(users).where(eq(users.email, email));
  if (!user) throw new Error('No account was created');
  return { id: user.id, email, cookie };
}

export async function newTeam(owner: Person, ...others: Person[]): Promise<string> {
  const [team] = await getDb().insert(teams).values({ name: 'Crew' }).returning({ id: teams.id });
  if (!team) throw new Error('No team was created');
  await getDb()
    .insert(members)
    .values([
      { teamId: team.id, userId: owner.id, role: 'owner' },
      ...others.map(({ id }) => ({ teamId: team.id, userId: id, role: 'member' as const })),
    ]);
  return team.id;
}

export function form(fields: Record<string, string>): FormData {
  const body = new FormData();
  for (const [name, value] of Object.entries(fields)) body.set(name, value);
  return body;
}

export const notFound = 'NEXT_HTTP_ERROR_FALLBACK;404';

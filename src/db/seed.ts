import { hashPassword } from 'better-auth/crypto';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { accounts, members, notes, teams, users } from './schema.ts';

const email = 'demo@example.com';
const password = 'demo-password-123';

if (process.env.NODE_ENV === 'production' && process.env.SEED_DEMO_DATA !== 'true') {
  throw new Error('Refusing to seed: NODE_ENV is production and SEED_DEMO_DATA is not true');
}

const connectionString = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('MIGRATION_DATABASE_URL or DATABASE_URL is required to seed');
}

const client = new pg.Client({ connectionString });
await client.connect();
try {
  const db = drizzle({ client });
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
  if (!existing) {
    const hash = await hashPassword(password);
    await db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({ name: 'Demo', email, emailVerified: true })
        .returning({ id: users.id });
      if (!user) throw new Error('Seed failed: demo user was not created');
      await tx.insert(accounts).values({
        userId: user.id,
        accountId: user.id,
        providerId: 'credential',
        password: hash,
      });
      const [team] = await tx
        .insert(teams)
        .values({ name: 'Demo team' })
        .returning({ id: teams.id });
      if (!team) throw new Error('Seed failed: demo team was not created');
      await tx.insert(members).values({ teamId: team.id, userId: user.id, role: 'owner' });
      await tx.insert(notes).values([
        { teamId: team.id, title: 'Try editing this', body: 'Select a note to change it.' },
        { teamId: team.id, title: 'Welcome', body: 'These notes are sample data.' },
      ]);
    });
    console.log(`Seeded ${email}`);
  }
} finally {
  await client.end();
}

import 'server-only';
import { eq, lt, sql } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { attempts } from '@/db/schema';

// Counts before the work is done, so parallel tries can't slip past the limit.
export async function countAttempt(
  key: string,
  { max, minutes }: { max: number; minutes: number },
): Promise<boolean> {
  const db = getDb();
  await db.delete(attempts).where(lt(attempts.expiresAt, sql`now()`));
  const [row] = await db
    .insert(attempts)
    .values({ key, count: 1, expiresAt: sql`now() + make_interval(mins => ${minutes})` })
    .onConflictDoUpdate({ target: attempts.key, set: { count: sql`${attempts.count} + 1` } })
    .returning({ count: attempts.count });
  return row !== undefined && row.count <= max;
}

export async function clearAttempts(key: string): Promise<void> {
  await getDb().delete(attempts).where(eq(attempts.key, key));
}

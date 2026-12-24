import { sql } from 'drizzle-orm';
import { connection } from 'next/server';
import { getDb } from '@/db/client';

export async function GET() {
  await connection();
  try {
    await getDb().execute(sql`select 1`);
    return new Response('ok');
  } catch (error) {
    console.error('Database check failed:', error);
    return new Response('database unavailable', { status: 503 });
  }
}

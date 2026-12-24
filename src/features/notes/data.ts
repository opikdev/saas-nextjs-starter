import 'server-only';
import { and, count, desc, eq, lt } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db/client';
import { notes, teams } from '@/db/schema';
import { requireMember } from '@/features/teams/member';
import { plans } from '@/lib/plans';
import type { NoteInput } from './schema';

const pageSize = 20;
const columns = { id: notes.id, title: notes.title, body: notes.body, updatedAt: notes.updatedAt };
const isId = (id: string) => z.uuid().safeParse(id).success;

export type Note = Pick<typeof notes.$inferSelect, keyof typeof columns>;

// Every function here checks the team itself, so no caller can reach another team's notes.
async function ownNote(teamId: string, id: string) {
  const { team } = await requireMember(teamId);
  return isId(id) ? and(eq(notes.id, id), eq(notes.teamId, team.id)) : undefined;
}

export async function listNotes(
  teamId: string,
  before?: string,
): Promise<{ notes: Note[]; next?: string }> {
  const { team } = await requireMember(teamId);
  const older = before && isId(before) ? lt(notes.id, before) : undefined;
  const rows = await getDb()
    .select(columns)
    .from(notes)
    .where(and(eq(notes.teamId, team.id), older))
    .orderBy(desc(notes.id))
    .limit(pageSize + 1);
  const page = rows.slice(0, pageSize);
  const last = page.at(-1);
  return rows.length > pageSize && last ? { notes: page, next: last.id } : { notes: page };
}

export async function getNote(teamId: string, id: string): Promise<Note | undefined> {
  const where = await ownNote(teamId, id);
  if (!where) return undefined;
  const [note] = await getDb().select(columns).from(notes).where(where);
  return note;
}

// Returns false when the plan has no room for another note. Locks the team while it counts, so
// parallel requests can't go over.
export async function createNote(teamId: string, input: NoteInput): Promise<boolean> {
  const { team } = await requireMember(teamId);
  return getDb().transaction(async (tx) => {
    const max = plans[team.plan].maxNotes;
    if (Number.isFinite(max)) {
      await tx
        .select({ id: teams.id })
        .from(teams)
        .where(eq(teams.id, team.id))
        .for('no key update');
      const [used] = await tx
        .select({ count: count() })
        .from(notes)
        .where(eq(notes.teamId, team.id));
      if ((used?.count ?? 0) >= max) return false;
    }
    await tx.insert(notes).values({ ...input, teamId: team.id });
    return true;
  });
}

export async function updateNote(teamId: string, id: string, input: NoteInput): Promise<boolean> {
  const where = await ownNote(teamId, id);
  if (!where) return false;
  const { rowCount } = await getDb().update(notes).set(input).where(where);
  return rowCount === 1;
}

export async function deleteNote(teamId: string, id: string): Promise<void> {
  const where = await ownNote(teamId, id);
  if (where) await getDb().delete(notes).where(where);
}

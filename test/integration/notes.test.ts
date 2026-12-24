import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getDb } from '@/db/client';
import { notes } from '@/db/schema';
import * as actions from '@/features/notes/actions';
import * as data from '@/features/notes/data';
import { plans } from '@/lib/plans';
import { form, newPerson, newTeam, notFound, type Person } from '../people';

let cookie = '';
vi.mock('next/headers', () => ({ headers: async () => new Headers({ cookie }) }));
vi.mock('next/cache', () => ({ refresh: vi.fn() }));
vi.mock('@/lib/email', () => ({ sendEmailLater: vi.fn() }));

let ada: Person;
let bob: Person;
let eve: Person;
let team = '';

async function addNote(title: string) {
  const input = form({ title, body: 'Text' });
  expect(await actions.createNote(team, {}, input)).toEqual({ saved: true });
  const [note] = (await data.listNotes(team)).notes;
  if (!note) throw new Error('No note was saved');
  return note;
}

const everyCall = (id: string) => {
  const input = form({ title: 'Taken', body: '' });
  return [
    () => data.listNotes(team),
    () => data.getNote(team, id),
    () => actions.createNote(team, {}, input),
    () => actions.updateNote(team, id, {}, input),
    () => actions.deleteNote(team, id),
  ];
};

beforeEach(async () => {
  [ada, bob, eve] = await Promise.all([newPerson(), newPerson(), newPerson()]);
  team = await newTeam(ada, bob);
  cookie = ada.cookie;
});

describe('people outside the team', () => {
  it('cannot read or change its notes', async () => {
    const { id } = await addNote('Private');
    await newTeam(eve);
    cookie = eve.cookie;
    for (const call of everyCall(id)) await expect(call()).rejects.toThrow(notFound);
    cookie = '';
    for (const call of everyCall(id)) await expect(call()).rejects.toThrow('NEXT_REDIRECT');
    cookie = ada.cookie;
    expect((await data.listNotes(team)).notes.map(({ title }) => title)).toEqual(['Private']);
  });

  it('cannot reach a note through their own team', async () => {
    const { id } = await addNote('Private');
    const other = await newTeam(eve);
    cookie = eve.cookie;
    expect(await data.getNote(other, id)).toBeUndefined();
    const result = await actions.updateNote(other, id, {}, form({ title: 'Taken', body: '' }));
    expect(result.message).toBe('This note no longer exists.');
    await expect(actions.deleteNote(other, id)).rejects.toThrow('NEXT_REDIRECT');
    cookie = ada.cookie;
    expect((await data.getNote(team, id))?.title).toBe('Private');
  });
});

describe('the team’s notes', () => {
  it('can be changed and deleted by any member', async () => {
    const { id } = await addNote('Draft');
    cookie = bob.cookie;
    await actions.updateNote(team, id, {}, form({ title: '  Final  ', body: 'Done' }));
    expect(await data.getNote(team, id)).toMatchObject({ title: 'Final', body: 'Done' });
    await expect(actions.deleteNote(team, id)).rejects.toThrow('NEXT_REDIRECT');
    expect(await data.getNote(team, id)).toBeUndefined();
  });

  it('explain invalid input and keep what was typed', async () => {
    const state = await actions.createNote(team, {}, form({ title: ' ', body: 'Keep me' }));
    expect(state.errors).toEqual({ title: 'Give the note a title.' });
    expect(state.values?.body).toBe('Keep me');
    expect((await data.listNotes(team)).notes).toEqual([]);
  });

  it('come in pages, newest first, with none missing', async () => {
    for (let index = 0; index < 23; index += 1) {
      await data.createNote(team, { title: `Note ${index}`, body: '' });
    }
    const first = await data.listNotes(team);
    const second = await data.listNotes(team, first.next);
    expect([first.notes.length, second.notes.length, second.next]).toEqual([20, 3, undefined]);
    const titles = [...first.notes, ...second.notes].map((note) => note.title);
    expect(titles).toEqual(Array.from({ length: 23 }, (_, index) => `Note ${22 - index}`));
  });

  it('are not found by an ID that is not one', async () => {
    expect(await data.getNote(team, "1' or true")).toBeUndefined();
    expect((await data.listNotes(team, 'nonsense')).notes).toEqual([]);
    await expect(data.listNotes('nonsense')).rejects.toThrow(notFound);
  });
});

it('never go over the Free plan’s limit, even when added at the same moment', async () => {
  const max = plans.free.maxNotes;
  const rows = Array.from({ length: max - 1 }, () => ({ teamId: team, title: 'Old', body: '' }));
  await getDb().insert(notes).values(rows);
  const input = { title: 'New', body: '' };
  const tries = await Promise.all([1, 2, 3, 4].map(() => data.createNote(team, input)));
  expect(tries.filter(Boolean)).toHaveLength(1);
  const state = await actions.createNote(team, {}, form({ title: 'More', body: 'Keep me' }));
  expect(state.message).toContain('no room for more notes');
  expect(state.values?.body).toBe('Keep me');
});

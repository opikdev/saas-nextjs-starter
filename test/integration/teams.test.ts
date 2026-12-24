import { eq, sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getDb } from '@/db/client';
import { invitations, members, users } from '@/db/schema';
import * as actions from '@/features/teams/actions';
import * as data from '@/features/teams/data';
import { emailTo, newEmail } from '../helpers';
import { form, newPerson, newTeam, notFound, type Person } from '../people';

let cookie = '';
vi.mock('next/headers', () => ({ headers: async () => new Headers({ cookie }) }));
vi.mock('next/cache', () => ({ refresh: vi.fn() }));
vi.mock('@/lib/email', () => ({ sendEmailLater: vi.fn() }));

let ada: Person;
let bob: Person;
let eve: Person;
let team = '';
const act = (person: Person) => {
  cookie = person.cookie;
};

const roles = async () => {
  const rows = await getDb().select().from(members).where(eq(members.teamId, team));
  return Object.fromEntries(rows.map(({ userId, role }) => [userId, role]));
};

async function inviteFrom(owner: Person, email: string) {
  act(owner);
  expect(await data.invite(team, email)).toBe('sent');
  const [invitation] = (await data.listInvitations(team)).filter((one) => one.email === email);
  if (!invitation) throw new Error('No invitation was saved');
  return invitation.id;
}

beforeEach(async () => {
  [ada, bob, eve] = await Promise.all([newPerson(), newPerson(), newPerson()]);
  team = await newTeam(ada, bob);
  act(ada);
});

describe('access', () => {
  it('lets members see the team, but only owners manage it', async () => {
    act(bob);
    expect(await data.listMembers(team)).toHaveLength(2);
    const calls = [
      () => actions.renameTeam(team, {}, form({ name: 'Mine' })),
      () => data.listInvitations(team),
      () => actions.invite(team, {}, form({ email: newEmail() })),
      () => actions.cancelInvitation(team, ada.id),
      () => actions.setRole(team, bob.id, 'owner'),
      () => actions.removeMember(team, ada.id),
      () => actions.deleteTeam(team),
    ];
    for (const call of calls) await expect(call()).rejects.toThrow(notFound);
    expect(await roles()).toEqual({ [ada.id]: 'owner', [bob.id]: 'member' });
  });

  it('shows outsiders nothing', async () => {
    act(eve);
    await expect(data.listMembers(team)).rejects.toThrow(notFound);
    await expect(actions.leaveTeam(team)).rejects.toThrow(notFound);
    expect(await data.listTeams()).toEqual([]);
  });

  it('ends as soon as someone is removed', async () => {
    expect(await actions.removeMember(team, bob.id)).toEqual({});
    act(bob);
    await expect(data.listMembers(team)).rejects.toThrow(notFound);
  });
});

describe('a team', () => {
  it('belongs to whoever creates it, and can be renamed and deleted', async () => {
    act(eve);
    expect((await actions.createTeam({}, form({ name: ' ' }))).error).toBe('Give the team a name.');
    await expect(actions.createTeam({}, form({ name: 'Lab' }))).rejects.toThrow('NEXT_REDIRECT');
    const [lab] = await data.listTeams();
    if (!lab) throw new Error('No team was created');
    expect((await actions.renameTeam(lab.id, {}, form({ name: '' }))).value).toBe('');
    expect(await actions.renameTeam(lab.id, {}, form({ name: 'Studio' }))).toMatchObject({
      done: 'Name saved.',
    });
    expect((await data.listTeams())[0]?.name).toBe('Studio');
    await expect(actions.deleteTeam(lab.id)).rejects.toThrow('NEXT_REDIRECT');
    expect(await data.listTeams()).toEqual([]);
  });

  it('keeps an owner, even when two leave at the same moment', async () => {
    expect((await actions.leaveTeam(team)).error).toContain('needs an owner');
    expect((await actions.setRole(team, ada.id, 'member')).error).toContain('needs an owner');
    expect((await actions.removeMember(team, ada.id)).error).toContain('needs an owner');

    await actions.setRole(team, bob.id, 'owner');
    const leaving = [ada, bob].map((person) => {
      act(person);
      return data.leaveTeam(team);
    });
    expect((await Promise.all(leaving)).sort()).toEqual(['done', 'last-owner']);
    expect(Object.values(await roles())).toEqual(['owner']);
  });

  it('lets a member leave, and ignores people who are not in it', async () => {
    expect(await data.setRole(team, eve.id, 'owner')).toBe('gone');
    expect(await data.setRole(team, 'nonsense', 'owner')).toBe('gone');
    expect(await data.removeMember(team, 'nonsense')).toBe('gone');
    expect(await actions.setRole(team, bob.id, 'king')).toEqual({});
    act(bob);
    await expect(actions.leaveTeam(team)).rejects.toThrow('NEXT_REDIRECT');
    expect(await roles()).toEqual({ [ada.id]: 'owner' });
  });
});

describe('an invitation', () => {
  it('reaches the address, and only its owner can accept it, once', async () => {
    const id = await inviteFrom(ada, eve.email);
    const email = await emailTo(eve.email, 'Join a team on Notes');
    expect(email.action?.url).toBe('http://localhost:3000/teams');

    act(bob);
    expect(await data.answerInvitation(id, true)).toBeUndefined();
    expect(await data.listMyInvitations()).toEqual([]);

    act(eve);
    expect(await data.listMyInvitations()).toEqual([{ id, teamName: 'Crew' }]);
    const answers = await Promise.all([1, 2].map(() => data.answerInvitation(id, true)));
    expect(answers.filter(Boolean)).toEqual([team]);
    expect((await roles())[eve.id]).toBe('member');
  });

  it('needs a confirmed address', async () => {
    const id = await inviteFrom(ada, eve.email);
    await getDb().update(users).set({ emailVerified: false }).where(eq(users.id, eve.id));
    act(eve);
    expect(await data.listMyInvitations()).toEqual([]);
    expect(await data.answerInvitation(id, true)).toBeUndefined();
  });

  it('can be declined, canceled, and runs out', async () => {
    const declined = await inviteFrom(ada, eve.email);
    act(eve);
    await actions.answerInvitation(declined, false);
    expect((await roles())[eve.id]).toBeUndefined();

    const canceled = await inviteFrom(ada, eve.email);
    await actions.cancelInvitation(team, canceled);
    act(eve);
    expect(await data.answerInvitation(canceled, true)).toBeUndefined();

    const old = await inviteFrom(ada, eve.email);
    await getDb()
      .update(invitations)
      .set({ expiresAt: sql`now() - interval '1 minute'` })
      .where(eq(invitations.id, old));
    act(eve);
    expect(await data.answerInvitation(old, true)).toBeUndefined();
    act(ada);
    expect(await data.listInvitations(team)).toEqual([]);
    expect(await data.invite(team, eve.email)).toBe('sent');
  });

  it('cannot be canceled from another team', async () => {
    const id = await inviteFrom(ada, newEmail());
    const other = await newTeam(eve);
    act(eve);
    await data.cancelInvitation(other, id);
    await data.cancelInvitation(other, 'nonsense');
    act(ada);
    expect(await data.listInvitations(team)).toHaveLength(1);
  });

  it('explains why it was not sent, and limits how many go out', async () => {
    const send = async (email: string) => (await actions.invite(team, {}, form({ email }))).error;
    expect(await send('nonsense')).toContain('Enter an email address');
    expect(await send(bob.email.toUpperCase())).toContain('already in the team');
    const email = newEmail();
    expect(await actions.invite(team, {}, form({ email }))).toEqual({
      done: `Invitation sent to ${email}.`,
    });
    expect(await send(email)).toContain('already has an invitation');
    const results = await Promise.all(
      Array.from({ length: 30 }, () => data.invite(team, newEmail())),
    );
    expect(results.filter((result) => result === 'sent')).toHaveLength(28);
    expect(await send(newEmail())).toContain('a lot of invitations');
  });
});

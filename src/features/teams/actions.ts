'use server';

import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import type { z } from 'zod';
import * as data from './data';
import { invitationSchema, teamSchema } from './schema';

export interface FormState {
  done?: string;
  error?: string;
  value?: string;
}

const text = (value: FormDataEntryValue | null) => (typeof value === 'string' ? value : '');

const firstMessage = (error: z.ZodError) => error.issues[0]?.message ?? 'Check this field.';

export async function createTeam(_: FormState, form: FormData): Promise<FormState> {
  const value = text(form.get('name'));
  const result = teamSchema.safeParse({ name: value });
  if (!result.success) return { value, error: firstMessage(result.error) };
  redirect(`/t/${await data.createTeam(result.data.name)}/notes`);
}

export async function renameTeam(teamId: string, _: FormState, form: FormData): Promise<FormState> {
  const value = text(form.get('name'));
  const result = teamSchema.safeParse({ name: value });
  if (!result.success) return { value, error: firstMessage(result.error) };
  await data.renameTeam(String(teamId), result.data.name);
  refresh();
  return { value: result.data.name, done: 'Name saved.' };
}

const inviteErrors = {
  'already-member': 'That person is already in the team.',
  'already-invited': 'That address already has an invitation. Cancel it first to send another.',
  'too-many': 'You sent a lot of invitations today. Try again tomorrow.',
};

export async function invite(teamId: string, _: FormState, form: FormData): Promise<FormState> {
  const value = text(form.get('email'));
  const parsed = invitationSchema.safeParse({ email: value });
  if (!parsed.success) return { value, error: firstMessage(parsed.error) };
  const result = await data.invite(String(teamId), parsed.data.email);
  if (result !== 'sent') return { value, error: inviteErrors[result] };
  refresh();
  return { done: `Invitation sent to ${parsed.data.email}.` };
}

export async function cancelInvitation(teamId: string, id: string): Promise<void> {
  await data.cancelInvitation(String(teamId), String(id));
  refresh();
}

export async function answerInvitation(id: string, accept: boolean): Promise<void> {
  const teamId = await data.answerInvitation(String(id), accept === true);
  if (teamId) redirect(`/t/${teamId}/notes`);
  refresh();
}

const lastOwner = 'A team needs an owner. Make someone else an owner first.';

export async function setRole(teamId: string, userId: string, role: string): Promise<FormState> {
  if (role !== 'owner' && role !== 'member') return {};
  const result = await data.setRole(String(teamId), String(userId), role);
  if (result === 'last-owner') return { error: lastOwner };
  refresh();
  return {};
}

export async function removeMember(teamId: string, userId: string): Promise<FormState> {
  const result = await data.removeMember(String(teamId), String(userId));
  if (result === 'last-owner') return { error: lastOwner };
  refresh();
  return {};
}

export async function leaveTeam(teamId: string): Promise<FormState> {
  if ((await data.leaveTeam(String(teamId))) === 'last-owner') return { error: lastOwner };
  redirect('/teams');
}

export async function deleteTeam(teamId: string): Promise<FormState> {
  await data.deleteTeam(String(teamId));
  redirect('/teams');
}

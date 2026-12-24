'use server';

import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import * as data from './data';
import { type NoteInput, noteSchema } from './schema';

export interface NoteFormState {
  saved?: boolean;
  message?: string;
  errors?: Partial<Record<keyof NoteInput, string>>;
  values?: NoteInput;
}

const text = (value: FormDataEntryValue | null) => (typeof value === 'string' ? value : '');

// Anyone can call an action with any arguments, so each one checks its input. The data functions
// check the user.
function parse(form: FormData): { input: NoteInput } | { state: NoteFormState } {
  const values = { title: text(form.get('title')), body: text(form.get('body')) };
  const result = noteSchema.safeParse(values);
  if (result.success) return { input: result.data };
  const { title, body } = z.flattenError(result.error).fieldErrors;
  return {
    state: {
      values,
      errors: { ...(title && { title: title[0] }), ...(body && { body: body[0] }) },
    },
  };
}

export async function createNote(
  teamId: string,
  _: NoteFormState,
  form: FormData,
): Promise<NoteFormState> {
  const parsed = parse(form);
  if ('state' in parsed) return parsed.state;
  if (!(await data.createNote(String(teamId), parsed.input))) {
    return {
      values: parsed.input,
      message: 'Your team has no room for more notes. Delete some, or upgrade the plan.',
    };
  }
  refresh();
  return { saved: true };
}

export async function updateNote(
  teamId: string,
  id: string,
  _: NoteFormState,
  form: FormData,
): Promise<NoteFormState> {
  const parsed = parse(form);
  if ('state' in parsed) return parsed.state;
  if (!(await data.updateNote(String(teamId), String(id), parsed.input))) {
    return { values: parsed.input, message: 'This note no longer exists.' };
  }
  refresh();
  return { saved: true, values: parsed.input };
}

export async function deleteNote(teamId: string, id: string): Promise<undefined> {
  await data.deleteNote(String(teamId), String(id));
  redirect(`/t/${teamId}/notes`);
}

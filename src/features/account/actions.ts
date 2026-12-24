'use server';

import * as data from './data';

export interface DeleteAccountState {
  deleted?: boolean;
  message?: string;
}

export async function deleteAccount(
  _: DeleteAccountState,
  form: FormData,
): Promise<DeleteAccountState> {
  const password = form.get('password');
  if (typeof password !== 'string' || !password || password.length > 128) {
    return { message: 'Enter your password.' };
  }
  const result = await data.deleteAccount(password);
  if ('deleted' in result) return { deleted: true };
  if (result.error === 'last-owner') {
    return {
      message: `You are the only owner of “${result.team}”. Make someone else an owner, or delete the team, then try again.`,
    };
  }
  return {
    message:
      result.error === 'too-many'
        ? 'Too many attempts. Wait 15 minutes, then try again.'
        : 'That password is wrong.',
  };
}

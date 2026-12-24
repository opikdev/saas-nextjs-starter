import 'server-only';
import { clearAttempts, countAttempt } from '@/lib/limit';

const key = (email: string) => `sign-in:${email}`;

export const countSignInAttempt = (email: string) =>
  countAttempt(key(email), { max: 10, minutes: 15 });

export const clearSignInAttempts = (email: string) => clearAttempts(key(email));

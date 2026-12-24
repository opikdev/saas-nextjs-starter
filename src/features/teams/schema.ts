import { z } from 'zod';

export const teamSchema = z.object({
  name: z.string().trim().min(1, 'Give the team a name.').max(60, 'Use 60 characters or fewer.'),
});

export const invitationSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254, 'Use 254 characters or fewer.')
    .pipe(z.email('Enter an email address, such as you@example.com.')),
});

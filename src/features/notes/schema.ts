import { z } from 'zod';

export const noteSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Give the note a title.')
    .max(200, 'Use 200 characters or fewer.'),
  body: z.string().max(10_000, 'Use 10,000 characters or fewer.'),
});

export type NoteInput = z.infer<typeof noteSchema>;

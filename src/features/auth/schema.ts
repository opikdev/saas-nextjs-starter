import { z } from 'zod/mini';

const email = z
  .string()
  .check(
    z.trim(),
    z.email('Enter an email address, such as you@example.com.'),
    z.maxLength(254, 'Use 254 characters or fewer.'),
  );
const newPassword = z
  .string()
  .check(
    z.minLength(12, 'Use 12 characters or more.'),
    z.maxLength(128, 'Use 128 characters or fewer.'),
  );
const currentPassword = z.string().check(z.minLength(1, 'Enter your password.'));

export const signUpSchema = z.object({
  name: z
    .string()
    .check(
      z.trim(),
      z.minLength(1, 'Enter your name.'),
      z.maxLength(100, 'Use 100 characters or fewer.'),
    ),
  email,
});
export const signInSchema = z.object({ email, password: currentPassword });
export const forgotPasswordSchema = z.object({ email });
export const resetPasswordSchema = z.object({ newPassword });
export const changePasswordSchema = z.object({ currentPassword, newPassword });

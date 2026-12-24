# 002. Use Better Auth with sessions in Postgres

- **Status**: accepted
- **Context**: Accounts need sign-up, email confirmation, password reset, and rate limits. Writing these by hand is easy to get wrong, and a hosted service adds a cost and an account to set up before the app runs.
- **Decision**: Use Better Auth, with its tables in our own schema. Sign-up takes no password. The person chooses it from the emailed link, so nobody can set a password for an address that isn't theirs and wait for its owner to confirm it.
- **Consequences**:
  - The app runs with no outside service, and the user data stays in our database.
  - Social sign-in, passkeys, and organizations are plugins or settings.
  - Better Auth limits attempts per network only, so `sign-in-limit.ts` adds a limit per account. Someone can use it to block an account's sign-in for 15 minutes. A password reset lifts the block.

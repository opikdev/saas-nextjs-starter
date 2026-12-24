# Customize the starter

## Name your app

Change `appName` in `src/lib/app.ts`, the description in `src/app/layout.tsx`, the home page in `src/app/page.tsx`, and the icon in `src/app/icon.svg`. Projects made with `pik new` already have their own package name.

## Change the look

Edit the colors, corner radius, and font in `src/app/globals.css`. The app follows the visitor's light or dark setting. Add more components with `yes n | pnpm exec shadcn add <name> --yes`. The `yes n` part keeps the components you already have.

## Change the plans

Edit `src/lib/plans.ts`. See [Payments](payments.md).

## Add a feature

Follow the [add-feature skill](../.agents/skills/add-feature/SKILL.md). It copies the notes feature step by step.

## Add social sign-in

Add the provider to `src/features/auth/server.ts`, and its keys to `src/lib/env.ts` and `.env.example`:

```ts
socialProviders: {
  github: { clientId: env.GITHUB_CLIENT_ID, clientSecret: env.GITHUB_CLIENT_SECRET },
},
```

Then call `authClient.signIn.social({ provider: 'github', callbackURL: '/start' })` from a button. See [Better Auth's providers](https://www.better-auth.com/docs/authentication/github).

## Send another email

Call `sendEmailLater()` from `src/lib/email.ts`. It sends after the response, and logs a failure instead of showing it to the visitor. Use `await sendEmail()` if the visitor must know that it failed.

## Remove the notes feature

Add your own feature first, so that teams have a page to open.

1. Delete `src/features/notes/`, `src/app/(app)/t/[team]/notes/`, `test/integration/notes.test.ts`, and `e2e/notes.spec.ts`.
2. Remove `notes` from `src/db/schema.ts` and `src/db/seed.ts`, then run `pnpm db:generate --name remove_notes`.
3. Replace `maxNotes` in `src/lib/plans.ts` with your own limit, and change the sentences about it in `src/app/page.tsx` and the billing page.
4. Search `src/` for `/notes`, and point those links at your own page.
5. Search `test/` and `e2e/` for `notes` and `Try editing this`, and update what they look for. Then run `pnpm verify` and `pnpm test:e2e`.

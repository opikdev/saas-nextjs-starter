# Architecture

One Next.js app serves the pages, the Server Actions, the auth endpoints, and Stripe's webhook. Postgres is the only other service it needs. Email goes out over SMTP, and payments happen on Stripe's pages.

## Where things live

| Path | Holds |
|---|---|
| `src/app/(auth)/` | Sign-in, sign-up, and password reset pages |
| `src/app/(app)/` | Pages that need a signed-in user |
| `src/app/(app)/t/[team]/` | Pages of one team |
| `src/app/(app)/start/` | Where people land after signing in: their team, or the list of teams |
| `src/app/api/stripe/webhook/`, `src/app/api/billing/return/` | Where Stripe reports changes, and sends people back |
| `src/app/api/auth/` | Better Auth's endpoints |
| `src/app/sign-out/` | Where the **Sign out** button posts. It's a plain form, so it works before the page's scripts load |
| `src/app/healthz/`, `src/app/readyz/` | Health checks. `readyz` also checks the database |
| `src/app/dev/` | The email inbox for development. `*.dev.tsx` files aren't in production builds |
| `src/features/auth/` | Auth settings, forms, and `requireUser()` |
| `src/features/teams/` | Teams, invitations, and `requireMember()` and `requireOwner()` |
| `src/features/billing/` | Checkout, the billing portal, and `syncTeam()` |
| `src/features/account/` | Deleting an account |
| `src/features/notes/` | The sample feature |
| `src/components/` | Shared components. `ui/` comes from shadcn/ui |
| `src/db/` | Schema, connection, migration runner, and demo data |
| `src/lib/` | Plans and prices, settings, email, and small helpers |
| `scripts/fake-stripe.ts` | The pretend Stripe for development and tests |
| `src/proxy.ts` | Redirects signed-out visitors before a page loads |

## How a page loads

1. Next.js sends the parts of the page that are the same for everyone right away. It prepared them at build time.
2. `src/proxy.ts` redirects to `/sign-in` if a page in `(app)` is opened with no session cookie. This only saves a page load. It doesn't check that the cookie is real.
3. Components inside `<Suspense>` run on the server for each request. They call a function in the feature's `data.ts`.
4. That function calls `requireMember(teamId)` with the ID from the address. It checks the session and the membership in the database, once per request. Without a valid session, it redirects to `/sign-in`. Someone outside the team gets "Page not found".

## How a change is saved

1. A form calls a Server Action in the feature's `actions.ts`.
2. The action checks the input with the Zod schema in `schema.ts`. If it's wrong, it returns the messages and what was typed.
3. The function in `data.ts` checks the team, or that the person owns it, and writes only that team's rows.
4. `refresh()` updates the page.

Next.js rejects Server Actions called from another site.

## How teams work

- A person can be in several teams, as an owner or a member. Owners also manage people, invitations, the plan, and the team itself.
- A team always has an owner. Changes that could remove the last one lock the team first, then undo themselves if none is left.
- An invitation belongs to an email address for 7 days. Whoever confirmed that address sees it on `/teams`. Each person can send 30 a day.
- Deleting an account also deletes the teams that nobody else is in. It's refused while someone is the only owner of a team with other people.

## How payments work

1. An owner selects **Upgrade**. `startCheckout()` locks the team, ends any open checkout, checks with Stripe that the team isn't already paying, and opens Stripe's page.
2. After paying, Stripe sends the person to `/api/billing/return`, which updates the plan and opens the billing page.
3. Stripe also calls the webhook, now and on every later change. The webhook checks the signature, then calls `syncTeam()`.
4. `syncTeam()` reads the team's subscriptions from Stripe, and saves them unless a later read already did. It never trusts what an event says, so late, repeated, and out-of-order webhooks do no harm.

Deleting a team deletes its Stripe customer first, which ends the subscription. If Stripe can't be reached, the team stays, so nobody pays for a team that's gone. [Payments](payments.md) covers plans, setup, and each status.

## How sign-in works

[Better Auth](https://www.better-auth.com) handles accounts, with its tables in `src/db/schema.ts`. Forms call its endpoints under `/api/auth/`, so its rate limits and origin checks apply. Signing out has its own route, which checks the origin itself.

- Sign-up asks for a name and an email address. The person chooses a password from the link in the email, which also confirms the address.
- Sessions last 7 days from the last day of use. `KeepSignedIn` in the `(app)` layout renews them. Scripts can't read the cookie.
- A password reset ends every session. Changing a password ends the other ones. Both turn off any reset links sent before.
- Sign-up and password reset answer the same way whether or not an account exists.
- Each network can try to sign in 3 times in 10 seconds. Each account allows 10 wrong guesses in 15 minutes from anywhere, and a password reset lifts that limit.

## Database users

`app_owner` owns the tables and runs migrations. The app connects as `app_user`, which can read and write rows but can't change the schema.

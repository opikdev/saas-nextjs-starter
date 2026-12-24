# Payments

Teams pay, not people. Everyone in a team shares its plan, and only owners can change it.

With `pnpm dev`, payments go to a pretend Stripe, where no money moves. Its pages let you pay, cancel, and pretend that a payment failed.

## Change prices and limits

Edit `src/lib/plans.ts`, then run `pnpm stripe:setup`. People who already pay keep their old price. Stripe's dashboard can move them to the new one.

`maxNotes` is the sample limit. `createNote()` in `src/features/notes/data.ts` shows how to check one: lock the team, count, then insert.

## Try it with your Stripe account

1. Copy your test key from [Stripe's dashboard](https://dashboard.stripe.com/test/apikeys) to `STRIPE_SECRET_KEY` in `.env`.
2. Run `pnpm stripe:setup`. It creates the plans and the billing portal. It's safe to run again.
3. Install the [Stripe CLI](https://docs.stripe.com/stripe-cli), then run this and leave it open:

   ```sh
   stripe listen --forward-to localhost:3000/api/stripe/webhook
   ```

4. Copy the `whsec_` secret it prints to `STRIPE_WEBHOOK_SECRET` in `.env`.
5. Stop `pnpm dev`, delete `.data`, and start it again. The old data has pretend customers.
6. Upgrade a team with the card `4242 4242 4242 4242`, any later date, and any code.

## Take real payments

1. Finish your Stripe account, and add your business name, support email, terms, and privacy links in its settings.
2. On your own machine, run the setup with your live key and your app's address:

   ```sh
   APP_URL=https://notes.example.com STRIPE_SECRET_KEY='<LIVE_KEY>' pnpm stripe:setup
   ```

   It also creates the webhook, and prints its secret once.
3. Set `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` where the app runs.
4. Upgrade a team with a real card, check that the plan changes, then refund it in the dashboard.

Never mix test and live keys on one database, because customers from one don't exist in the other.

A key with fewer permissions is safer where the app runs. Create a [restricted key](https://docs.stripe.com/keys#limit-access) that can write customers, checkout sessions, and billing portal sessions, and read prices, subscriptions, and portal configurations.

## What each status means

| In Stripe | Plan | What people see |
|---|---|---|
| `active`, `trialing` | Paid | When it renews, or when it ends if canceled |
| `past_due` | Paid | A warning to update the card, while Stripe tries again |
| `unpaid`, `paused` | Free | The upgrade button opens the portal, to pay what's owed |
| `canceled`, `incomplete`, `incomplete_expired` | Free | The upgrade button starts a new subscription |

Choose what happens after the last failed payment in [Stripe's settings](https://dashboard.stripe.com/settings/billing/automatic). Canceling the subscription is the simplest.

## Add more

- **Another paid plan:** add it to `src/lib/plans.ts`, and an `UpgradeButton` for it in `src/app/(app)/t/[team]/billing/page.tsx`. Run `pnpm stripe:setup`, which also lets people switch plans in the portal.
- **Bank debits, and other ways to pay that take days:** cards are the only kind tested here. Before you turn on others in Stripe's dashboard, try one with your test key, because the plan can start before the money arrives.
- **A free trial:** pass `subscription_data: { trial_period_days: 14 }` when `startCheckout()` creates the session.
- **Tax:** turn on [Stripe Tax](https://docs.stripe.com/tax/checkout), then pass `automatic_tax: { enabled: true }` and `customer_update: { address: 'auto' }` in the same place.
- **A price per person:** pass the number of members as `quantity` at checkout, and update the subscription in Stripe when someone joins or leaves.

# 008. Use a pretend Stripe in development

- **Status**: accepted
- **Context**: Trying a payment normally needs a Stripe account, keys, products, and the Stripe CLI. Tests that call Stripe need the network and share one account.
- **Decision**: `scripts/fake-stripe.ts` is a small server with the few endpoints this app uses, a checkout page, and signed webhooks. `pnpm dev` starts it when there's no `STRIPE_SECRET_KEY`, and the tests always use it. The app reaches it through the real `stripe` package, so it runs the same code as in production.
- **Consequences**:
  - Upgrading, canceling, and failed payments work right after `pnpm install`.
  - It isn't in production builds, and the app refuses a `STRIPE_API_URL` that isn't on this machine.
  - It only knows what this app uses. If you call a new Stripe endpoint, add it there, and try it with a real test key before you release.

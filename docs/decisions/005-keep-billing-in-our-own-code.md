# 005. Keep billing in our own code

- **Status**: accepted
- **Context**: Stripe's webhooks can arrive late, twice, or out of order. Apps that save what an event says end up with canceled teams on a paid plan, or paying teams on Free. Better Auth has a Stripe plugin, but in December 2026 it had open bugs of this kind.
- **Decision**: Use the `stripe` package directly. A webhook only says that something changed. `syncTeam()` then takes a number, reads the team's subscriptions from Stripe, and saves them unless a later read already did. Checkout and card changes happen on Stripe's own pages.
- **Consequences**:
  - The order and number of webhooks don't matter. If one fails, Stripe sends it again.
  - Each webhook costs one request to Stripe.
  - No database connection waits for Stripe during a webhook, so a slow Stripe doesn't slow down the app.
  - Starting a checkout and deleting a team do keep the team locked while Stripe answers, because they must not overlap.

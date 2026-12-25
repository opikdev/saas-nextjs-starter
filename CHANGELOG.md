# Changelog

All notable changes to this project are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## [0.1.2] - 2026-12-25

### Fixed

- **Sign out** works before the page's scripts load. Until now, an early press did nothing, and the person stayed signed in.

## [0.1.1] - 2026-12-25

### Fixed

- After a wrong password, deleting an account moves focus back to the field, so screen readers read the message. The message no longer shows again when someone returns to the page.

## [0.1.0] - 2026-12-24

### Added

- Next.js app with a sample notes feature that belongs to teams, built with Server Components and Server Actions.
- Accounts with sign-up by email link, password reset, password changes, sign-in limits, and account deletion.
- Teams with owners, members, and invitations by email.
- Stripe subscriptions for teams, with checkout, a billing portal, webhooks, and a limit on the Free plan.
- `pnpm stripe:setup`, which creates the plans, portal, and webhook in a Stripe account.
- `pnpm dev`, which starts the app with its own Postgres, demo data, email inbox, and pretend Stripe, without Docker or accounts.
- Postgres with Drizzle migrations, and separate owner and app users.
- Docker image, Compose stack, and dev container.
- Unit, integration, and browser tests with CI, security scans, and image releases.

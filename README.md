# SaaS Next.js starter

A production-ready SaaS app in Next.js: accounts, teams, and Stripe subscriptions, already working together. One command runs all of it, payments included, without a Stripe account.

[![CI](https://github.com/opikdev/saas-nextjs-starter/actions/workflows/ci.yml/badge.svg)](https://github.com/opikdev/saas-nextjs-starter/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

## Features

- **One command to run:** `pnpm dev` starts the app, its own Postgres, demo data, an email inbox, and a pretend Stripe. No Docker, accounts, or settings file.
- **Payments that stay right:** Stripe checkout and billing portal, with plans in one file. Webhooks can arrive late, twice, or out of order without changing the result, and two clicks never pay twice.
- **Teams:** owners and members, invitations by email, and several teams per person. A team always keeps an owner.
- **Private by default:** every query checks the team itself, so one team can't reach another's data. Tests try it from outside.
- **Plan limits:** a sample limit on the Free plan that holds even when requests arrive at the same moment.
- **Accounts that are finished:** sign-up by email link, password reset, sign-in limits, and account deletion that also ends subscriptions.
- **UI you own:** a home page with pricing, Tailwind CSS 4, and shadcn/ui components, with light and dark colors and accessibility tests.
- **Ready to deploy:** a non-root Docker image, safe database migrations, health checks, and security headers.
- **Agent-ready:** `AGENTS.md`, skills, and checks that keep coding agents on track.

It leaves out what many apps never need, such as an admin dashboard, translations, and prices per person. [Payments](docs/payments.md#add-more) shows how to add trials, tax, and more plans.

## Quick start

You need Node 26 or later and pnpm:

```sh
git clone https://github.com/opikdev/saas-nextjs-starter
cd saas-nextjs-starter
pnpm install
pnpm dev
```

Open <http://localhost:3000>, and sign in as `demo@example.com` with the password `demo-password-123`. If port 3000 is taken, `pnpm dev` uses the next free one and prints the address.

Open **Billing** and upgrade the demo team. The payment page is a pretend one, so no money moves.

To try your own account, sign up with any address. The email with your link arrives at <http://localhost:3000/dev/emails>, not in a real inbox.

To run the production image instead, with only Docker installed, run `docker compose up --build --wait web`. Emails then arrive at <http://localhost:8025>, and payments are off.

## Start your own project

Create a renamed copy with [pik](https://github.com/opikdev/pik). It downloads this starter's latest release, then sets your project name and GitHub owner:

```sh
pik new saas-nextjs-starter my-app
```

Or select **Use this template** on GitHub. That copy keeps the name `saas-nextjs-starter` and the owner `opikdev`, so follow `pik.yaml` by hand: swap the `replace` text, delete the `exclude` paths, and run the `setup` commands.

## Usage

`pnpm dev` needs no settings. To change one, copy `.env.example` to `.env`. To start over with an empty database, stop `pnpm dev` and delete `.data`.

| Task | Command |
|---|---|
| Run lint, types, tests, the build, and repo checks | `pnpm verify` |
| Test the production build in a browser | `pnpm build && pnpm test:e2e` |
| Create a migration after editing `src/db/schema.ts` | `pnpm db:generate --name <what_it_does>` |
| Create the plans in your Stripe account | `pnpm stripe:setup` |
| Add a shadcn/ui component | `yes n \| pnpm exec shadcn add <name> --yes` |

The browser tests need Chromium. Install it once with `pnpm exec playwright install chromium`, and stop `pnpm dev` before you run them.

To connect Stripe or change the prices, see [Payments](docs/payments.md). To change the look, add a feature, or remove the notes, see [Customize the starter](docs/customize.md). Before you deploy, read [Go live](docs/deploy.md).

## Project structure

| Path | Purpose |
|---|---|
| `src/app/` | Pages and endpoints |
| `src/features/` | The code behind each feature. `notes` is the sample |
| `src/components/` | Shared UI components |
| `src/db/`, `migrations/` | Database schema, connection, and migrations |
| `src/lib/` | Plans and prices, settings, email, and small helpers |
| `test/`, `e2e/` | Unit and integration tests, and browser tests |
| `docs/` | [Architecture](docs/architecture.md), guides, and [decisions](docs/decisions/) |

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request, and follow the [code of conduct](CODE_OF_CONDUCT.md).

## Security

Report vulnerabilities privately, as described in [SECURITY.md](SECURITY.md).

## License

Released under the [MIT License](LICENSE).

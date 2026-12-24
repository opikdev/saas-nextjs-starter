# Go live

The app is one Docker image that needs a Postgres 18 database, an SMTP server, and a Stripe account to take payments. It runs anywhere that runs containers.

## Settings

The server stops at startup if one of these is missing or wrong.

| Setting | Required | What it is |
|---|---|---|
| `APP_URL` | Yes | The address people open, such as `https://notes.example.com`. Email links and origin checks use it |
| `AUTH_SECRET` | Yes | At least 32 random characters. Create one with `openssl rand -hex 32`. Changing it signs everyone out |
| `DATABASE_URL` | Yes | Connects as `app_user` |
| `SMTP_URL` | Yes | Your email provider's SMTP address, such as `smtps://user:password@smtp.example.com` |
| `EMAIL_FROM` | Yes | An address your provider lets you send from, such as `Notes <notes@example.com>` |
| `STRIPE_SECRET_KEY` | For payments | Your Stripe key. Without it, the billing page says that payments aren't set up yet |
| `STRIPE_WEBHOOK_SECRET` | With the key | Proves that a webhook comes from Stripe. [Payments](payments.md#take-real-payments) shows how to get both |
| `TRUSTED_PROXY_HOPS` | No | How many proxies add to `X-Forwarded-For`. Default `1` |
| `DATABASE_POOL_MAX` | No | Connections per server. Default `10` |
| `DATABASE_STATEMENT_TIMEOUT_MS` | No | Stops slow queries. Default `5000` |
| `PORT` | No | Default `3000` |

Keep secrets in your platform's secret store, never in the image.

## Set up the database

1. Run `docker/postgres/init.sql` once as the database owner. It creates `app_user`.
2. Give `app_user` your own password, because the file has a development one:

   ```sql
   ALTER ROLE app_user PASSWORD '<PASSWORD>';
   ```

3. Turn on your provider's backups, with point-in-time recovery.

Add `?sslmode=verify-full` to the database URLs when Postgres isn't on a private network.

## Deploy a version

1. Migrate the database with the new image, as the owner. Running it more than once, or from several servers at once, is safe:

   ```sh
   docker run --rm -e MIGRATION_DATABASE_URL='<OWNER_URL>' <IMAGE> node migrate.mjs
   ```

2. Start the new image, and send it traffic when `/readyz` returns 200.
3. Use `/healthz` to decide when to restart a server. It doesn't check the database, so an outage there doesn't cause restarts.

The old version keeps running during a deploy, so make each migration work with both. For example, stop using a column in one release, and drop it in the next.

## Put a proxy in front

The app serves plain HTTP, so your platform or proxy must provide HTTPS. Make sure people can't reach the app without going through it.

Sign-in limits count attempts per address, which the app reads from `X-Forwarded-For`. Set `TRUSTED_PROXY_HOPS` to the number of proxies that add to that header. If it's too high, clients can fake their address. If it's too low, everyone shares one limit.

## Run several servers

Sessions and sign-in limits are in Postgres, so any server can answer any request. Two things need care:

- Build one image and run it everywhere. Servers from different builds can't read each other's Server Actions.
- If you add `use cache`, each server keeps its own copy. See Next.js's [self-hosting guide](https://nextjs.org/docs/app/guides/self-hosting) to share it.

## Watch for errors

The app logs to standard output. To send errors to a tracker, export `onRequestError` from `src/instrumentation.ts`. For traces, follow Next.js's [OpenTelemetry guide](https://nextjs.org/docs/app/guides/open-telemetry).

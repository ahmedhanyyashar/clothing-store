# Runbooks

What to do when an alert arrives or a routine job is due. Every alert is an email to the address in the stack's `alertEmail` setting; each names the runbook that answers it. The commands assume the AWS CLI is signed in to the production account and that the values in the Deploy workflow's `production` environment (`INSTANCE_ID`, `ECR_REPOSITORY_URL`, `APP_URL`) are in the shell.

The shop runs on one server, and commands on it go through AWS Systems Manager, so no port is open for them. This function runs a command there and prints its output (the wait polls for about three minutes; a slow command needs a longer wait or a second look with `get-command-invocation`):

```bash
on_server() { node scripts/remote.mjs "$1"; }
```

The app's log (and the upkeep's) goes to the CloudWatch log group `/clothing-store-app-<environment>`, kept 14 days, and the failure alarms below read it. `on_server "docker logs --since 1h shop-app"` may still work from Docker's local cache of the log; the log group is the one to trust (`aws logs tail /clothing-store-app-production --since 1h`).

A server created before the log group existed does not pick it up by itself, because its start-up script runs only once. Once, after the stack is applied: add the two lines `LOG_GROUP=/clothing-store-app-production` and `LOG_REGION=<the stack's region>` to `/opt/shop/images`, copy the new `infra/server/shop.sh` to `/opt/shop/shop.sh`, run `/opt/shop/shop.sh start` after removing the app container (`docker rm -f shop-app`), and add the line `ExecStartPost=/usr/bin/aws cloudwatch put-metric-data --region <region> --namespace ClothingStore/production --metric-name UpkeepSucceeded --value 1` to `/etc/systemd/system/shop-maintenance.service` followed by `systemctl daemon-reload`. Until then `upkeep-timer` is in the alarm state, which is correct: nothing reports.

## Alerts

| Alert (CloudWatch alarm)                            | Meaning                                                                                      | Runbook                                                               |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `server-status`                                     | The server's own status checks failed for ten minutes: the machine or its network is broken. | [The server is down](#the-server-is-down)                             |
| `cpu-credits`                                       | The server's CPU credits are nearly spent, so it is held to a fraction of its speed.         | [The server is slow](#the-server-is-slow)                             |
| Budget (80% of the limit, or a forecast above 100%) | The month's cost is heading past `budgetUsd`.                                                | Look at Cost Explorer; destroy a forgotten stack, or raise the limit. |

| `upkeep-timer` | The upkeep timer reported no finished run for two hours: the timer is missing or stopped, or the run fails. | [An upkeep step failed](#an-upkeep-step-failed) |
| `payment-mismatch` | A Stripe payment did not match its order. | [A payment did not match](#a-payment-did-not-match) |
| `webhook-failed` | Handling a Stripe webhook threw. | [A webhook failed](#a-webhook-failed) |
| `refund-failed` | A refund Stripe was asked for failed. | [A refund is owed](#a-refund-is-owed) |
| `email-gave-up` | An email failed repeatedly and is no longer retried. | [An email gave up](#an-email-gave-up) |
| `sign-in-failed` | More than 20 email sign-ins failed within ten minutes: someone may be guessing passwords. | [Sign-ins are failing](#sign-ins-are-failing) |

The four failure alarms fire on one matching log line within five minutes; the app logs each message in `src/app/api/webhooks/stripe/route.ts`, `src/features/admin/order-actions.ts` and `src/lib/email/mailer.ts`. `sign-in-failed` fires when the sum of `sign-in failed` lines passes 20 in ten minutes (`src/features/auth/sign-in-log.ts`). A refused permission (`permission denied`) and a rate-limit hit (`rate limit hit`) are logged as warnings and send no email.

## The server is down

1. Look at the instance's status in the EC2 console. If the system check failed, stop and start the instance (a reboot does not move it to new hardware). The address is an Elastic IP, so CloudFront keeps reaching it.
2. The containers restart with Docker. Check `on_server "docker ps"` shows `shop-app` and `shop-database`, and that `$APP_URL/api/ready` answers.
3. If the disk is lost, restore it from a snapshot (see [Back up and restore the database](#back-up-and-restore-the-database)).

## The server is slow

Spent CPU credits mean the load is steady, not a burst. Read `on_server "docker stats --no-stream"` and the log for the cause (a crawler, a stuck upkeep run). The instance can be changed to a larger type in the stack (`t4g.small` has twice the memory); the data stays on its disk.

## Deploy

A push to `main` that passes CI deploys by itself (the Deploy workflow), when the `DEPLOY_ENABLED` variable is `true`. By hand: Actions, Deploy, Run workflow on `main`.

The workflow builds the app image and the migration image from the commit, pushes both to the registry, and tells the server to deploy (`/opt/shop/shop.sh deploy`): it pulls both images, runs the migration, and only if that succeeds restarts the app on the new image. The workflow then calls `/api/ready` on the live site. If the migration fails, nothing is restarted, the running version carries on and the workflow fails. The restart takes the site down for a few seconds.

Migrations run before the new code starts and are never undone, so each one must work with the version that is still running: add a column first and use it in a later release; remove a column only after no running code reads it.

## Roll back

A deploy that passed its checks but misbehaves is rolled back by making the previous image the live one:

```bash
good=<the commit SHA of the last good release>
repo=$(basename "$ECR_REPOSITORY_URL")
manifest=$(aws ecr batch-get-image --repository-name "$repo" --image-ids imageTag="$good" --query 'images[0].imageManifest' --output text)
aws ecr put-image --repository-name "$repo" --image-tag latest --image-manifest "$manifest"
on_server "/opt/shop/shop.sh deploy"
curl --fail "$APP_URL/api/ready"
```

Then revert the change on `main` so the next deploy does not bring it back. The scheduled upkeep runs the image tagged `latest`, so it rolls back with the shop.

## Back up and restore the database

The database is a container on the server's disk. A lifecycle policy (`daily-snapshots`, `infra/data/snapshots.ts`) takes a snapshot of that disk every day at 03:00 UTC and keeps the last seven; the snapshot of the encrypted disk is encrypted. The disk carries the tag `DailySnapshot` that the policy selects, set on the instance by the stack (check in the EC2 console that the policy lists the volume). Before a risky change, take a copy by hand as well.

A snapshot of the whole disk (the volume id is on the instance in the EC2 console):

```bash
aws ec2 create-snapshot --volume-id <the server's root volume> --description "shop before <change>"
```

Or a dump of the database, which lies on the same disk until you copy it off (`aws ssm start-session` gives a shell for that):

```bash
on_server "docker exec shop-database pg_dump -U postgres -Fc -d clothing_store -f /tmp/shop.dump"
on_server "docker exec shop-database pg_restore -U postgres --clean --if-exists --no-owner -d clothing_store /tmp/shop.dump"
```

The second command restores it into the running database. To restore a snapshot, create a volume from it, stop the instance, swap it in as the root volume and start the instance; the containers come back with their data.

A server restored from a snapshot starts with the log variables in `/opt/shop/images`, and its instance profile may lack permission to the log group, so the app does not start. Remove the `LOG_GROUP` and `LOG_REGION` lines from the copy (or grant the permission) before `/opt/shop/shop.sh start`.

The copy's maintenance timer acts on live services (email, metric). Disable the timer on the copy before it starts.

1. Check `/api/ready` and an order page.
2. Keep the damaged volume until the shop is confirmed healthy, then delete it.

Payments made after the copy was taken are in Stripe but not in the database. Settle them by replaying the events from Stripe's dashboard (see [A webhook failed](#a-webhook-failed)); the handler ignores an event it has already stored.

### Restore drill

Carried out on 2026-12-10 with PostgreSQL 16 containers (the engine the database runs). It shows that a dump of a migrated and seeded database restores into an empty instance with the same data and that the migrations see nothing left to apply. The restore on the server above is rehearsed with the release checklist.

1. Start two empty instances: `docker run -d --name drill-src -e POSTGRES_PASSWORD=pw -e POSTGRES_DB=shop -p 55441:5432 postgres:16-alpine`, and the same as `drill-new` on port 55442 with `POSTGRES_DB=postgres`.
2. Against the first, run `pnpm db:deploy` and `pnpm db:seed` with `DATABASE_URL=postgresql://postgres:pw@localhost:55441/shop`.
3. Dump it: `docker exec drill-src pg_dump -U postgres -Fc -d shop -f /tmp/shop.dump`.
4. Copy the file across with `docker cp` and create the empty target: `docker exec drill-new psql -U postgres -c "create database restored"`.
5. Restore: `docker exec drill-new pg_restore -U postgres --no-owner --exit-on-error -d restored /tmp/shop.dump`.
6. Compare row counts of `product`, `order`, `order_item`, `user`, `audit_log` and `_prisma_migrations`. Both instances gave 14, 72, 136, 13, 144 and 12.
7. Run `pnpm db:deploy` against the restored database; it reports no pending migrations.
8. Remove both containers with `docker rm -f drill-src drill-new`.

### Server drill

Carried out on 2026-12-17 on a throwaway AWS server.

- Restore from a snapshot taken that minute: ready in 277 s against a target of 4 hours. The orders (75) and products (14) matched the live counts. With the daily policy, up to one day of data can be lost.
- Rollback to the previous image against the migrated database: ready in 14 s, rolled forward again in 7 s, with no migration pending. The drill edited the server's image file and left the `latest` tag in the registry alone, so the tag commands under Roll back were not exercised.

## A payment did not match

The shop kept the order as it was and logged `stripe payment did not match its order`. No retry follows, because the same event would fail the same way.

1. Find the order by the number in the log line, and the payment in Stripe.
2. If the customer paid the wrong amount or the order was already cancelled, refund the payment in Stripe.
3. If the order is right and the amount is a legitimate change, correct the order by cancelling it and asking the customer to order again.

## A webhook failed

`stripe webhook failed` means something threw while handling an event, often a brief database or network failure. Stripe delivers the event again for days.

1. Read the error in the log line.
2. When the cause is fixed, resend the event from Stripe's dashboard (Developers, Webhooks, the event, Resend). Resending is safe: an event id is stored with its effects and a second copy changes nothing.
3. Orders whose events were lost are settled by the scheduled upkeep within half an hour, by asking Stripe about each waiting order.

## An email gave up

The message is kept in the outbox with its last error. Fix the cause (usually the mail server's credentials or its sending limits in `SMTP_URL`), then reset the count so the upkeep tries again:

```sql
UPDATE email_outbox SET attempts = 0 WHERE attempts >= 8;
```

Run it on the server inside the database container: `on_server "docker exec shop-database psql -U postgres -d clothing_store -c 'UPDATE email_outbox SET attempts = 0 WHERE attempts >= 8'"`.

## A refund is owed

A cancelled order whose payment is still `PAID` is a refund owed. The admin order page shows it with a retry button, which refunds through Stripe and records the result in the audit log.

1. Retry from the order page.
2. If Stripe refuses, the log line `order <number>: refund failed` carries the reason. A payment already refunded or disputed in Stripe's dashboard is settled there; one past the refund window is refunded to the customer another way.
3. Cancel nothing else on the order while the refund is owed.

## Sign-ins are failing

The log lines carry no address, so read them for volume and timing, and the `rate limit hit` lines with scope `auth` for who was slowed down. A single account under attack is limited by the auth library's own rate limit; a flood from many sources is stopped at the CDN.

```bash
aws logs filter-log-events --log-group-name /clothing-store-app-production --filter-pattern '"sign-in failed"' --start-time $(($(date +%s) - 3600))000 | head -50
```

If shoppers report being unable to sign in rather than an attack, check the database and the mail server (an unverified address is refused too).

## An upkeep step failed

The upkeep runs on the server every 30 minutes as a systemd timer, and after each finished run it reports to CloudWatch; the `upkeep-timer` alarm fires when two hours pass without a report. First check the timer exists: `on_server "systemctl list-timers shop-maintenance.timer"`. `maintenance step failed: <step>` in its log names the step.

```bash
on_server "journalctl -u shop-maintenance --since '2 hours ago' --no-pager | tail -50"
```

The steps do not depend on each other, so a failing step does not stop the others, and each runs again on the next schedule. Run the whole upkeep by hand with `pnpm maintenance` against the right `DATABASE_URL`, or on the server with `on_server "/opt/shop/shop.sh task node maintenance.mjs"`.

## Rotate a secret

Secrets are Pulumi configuration, written to root-only files on the server (`/opt/shop/app.env`, `database.env`). The server's start-up script runs once, when the machine is created, and is not replaced when it changes, because the database lives on the same disk. So a changed secret reaches the server by hand: set it in Pulumi (so the stack knows it), put it in the file, and restart the app:

```bash
cd infra
pulumi config set --secret <name>        # for example stripeSecretKey
pulumi up                                # records the change; the server is left alone
on_server "sed -i 's|^STRIPE_SECRET_KEY=.*|STRIPE_SECRET_KEY=<the new value>|' /opt/shop/app.env && /opt/shop/shop.sh start"
```

(`shop.sh start` leaves the database running and recreates the app container, so it reads the new value. For the database secrets, restart the database too: `docker rm -f shop-database` first.)

| Secret                | Before and after                                                                                                                                                          |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `stripeSecretKey`     | Create the new key in Stripe, set it, deploy, then delete the old key.                                                                                                    |
| `stripeWebhookSecret` | Roll the endpoint's signing secret in Stripe (which keeps the old one valid for a while), set the new one, deploy.                                                        |
| `betterAuthSecret`    | Signs every user out, because sessions are signed with it. Do it outside busy hours.                                                                                      |
| `googleClientSecret`  | Optional. Add a new secret in Google's console, set it, deploy, then delete the old one.                                                                                  |
| `smtpUrl`             | Optional. Change the credentials at the mail provider, set the new URL, deploy.                                                                                           |
| The database password | Generated by the stack and stored inside the database's own files too. Change it with `ALTER USER` in the database, then in both env files, then restart both containers. |

## Release checklist

Before the first release, and after any change to payments:

1. A full deploy succeeds, and so does a rollback (see above).
2. The provider suite passes against Stripe's test mode (`pnpm test:provider`, run weekly by the Provider checks workflow).
3. One card payment goes through Stripe's hosted page, which asks a bot check and so cannot be driven by a test. Run a copy of the app with `STRIPE_API_URL` unset and the Stripe CLI forwarding events (`stripe listen --forward-to localhost:3000/api/webhooks/stripe`, whose printed secret becomes `STRIPE_WEBHOOK_SECRET`). Check out by card, pay with test card `4242 4242 4242 4242`, and confirm the order page shows paid and the confirmation email arrives.
4. A snapshot or dump restore succeeds and the shop runs against it.
5. The alerts reach the alert address: confirm the subscription to the alert topic and set one alarm to the alarm state with `aws cloudwatch set-alarm-state --alarm-name <name> --state-value ALARM --state-reason test`.
6. A load test of browsing gives a baseline: `k6 run -e BASE_URL=<the site> scripts/load/browse.js` against a copy of the stack, with the result and the stack's size written beside the release. `pnpm tsx --env-file=.env scripts/load/checkout.ts 300 10` does the same for checkout (orders placed, how many at once).

### Load baseline

Taken on 2026-12-10 on the development stack, not on the production one: one Windows machine with 24 logical processors, the production build served by `pnpm start` (one Node process), PostgreSQL 16 in a Docker container on the same machine, the sample catalog (14 products, 13 accounts, 72 orders), and the payment, mail and photo services stubbed. There is no network between the load generator and the app and no CDN in front, so these figures show the application's own cost and say nothing about the production stack's capacity. Repeat the run against a copy of the production stack before relying on them.

| Run                                                                                       | Result                                                                                                                            |
| ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Browse, `scripts/load/browse.js`: 20 visitors for 2 minutes (home, shop, filter, product) | 2,985 requests, 0 failed, 2,388 of 2,388 checks passed, median 15 ms, 95th percentile 51 ms, slowest 172 ms                       |
| Checkout, `scripts/load/checkout.ts`: 50 cash orders one at a time                        | 111 orders a second, median 7 ms, 95th percentile 21 ms, slowest 47 ms                                                            |
| Checkout, 300 cash orders 10 at a time                                                    | 530 orders a second, median 18 ms, 95th percentile 30 ms, slowest 76 ms; 71 refused because the sample stock ran out, none failed |
| Shop search, 50,000 products, `/shop?q=shirt`                                             | page in 25 ms; the database's search takes 17 ms for 6,258 matches and 18 ms for none                                             |

Checkout is a server action behind sign-in, so the checkout run calls the order placement (the stock-taking transaction) directly. It does not include the page, the sign-in or the payment provider.

### Search at the expected size

The shop's name search is a case-insensitive `LIKE` with no index. A shop of this kind holds a few hundred products. Measured with 50,000 products (3,500 times the sample) on the development stack above, the search scans the table in under 20 ms and the shop page renders in about 25 ms, against the one second the requirements allow, so no trigram or full-text index is added. Add a trigram index on `product.name` when a measurement at the catalogue's real size takes the shop page past 500 ms.

### Supported browsers

The shop supports the current and previous release of Chrome, Edge, Firefox and Safari, on desktop and phone. The production build targets Chrome and Edge 111, Firefox 111 and Safari 16.4 and later (the Next.js default). CI drives the shopper journeys in Chromium (desktop and phone viewport) and Firefox; Safari is not run in CI, so a Safari fault is found by hand. Older browsers, including Internet Explorer, are not supported.

# Design decisions

Each entry gives the decision and the reason for it. Numbers are stable: code, tests and other documents refer to them.

## 1. Squash-merged pull requests with Conventional Commits

Work lands as small pull requests merged with squash, with commit messages and pull request titles in Conventional Commits form, enforced by commitlint locally and in CI.
**Reason.** A linear history reads as a changelog and any change is easy to revert.

## 2. TypeScript, ESLint and Prisma are held at the newest majors the toolchain supports

All other dependencies track the latest releases. TypeScript is at 6.x, ESLint at 9.x and Prisma at 7.x.
**Reason.** `typescript-eslint` does not run on TypeScript 7, the plugins bundled with the Next.js lint config do not support ESLint 10, and the newest Prisma CLI is a pre-release that does not match the stable client.

## 3. Fixed security headers on every route

`next.config.ts` sets `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` and `Strict-Transport-Security` on every route. The Content-Security-Policy is set per request (decision 44).
**Reason.** These headers are safe whatever the application loads, so they are static.

## 4. The health check is liveness only

`GET /api/health` returns `{ "status": "ok" }` and checks no dependency.
**Reason.** If it failed when a dependency is down, an outage elsewhere would get healthy instances killed and replaced.

## 5. The environment is validated at startup and declares only what is used

`src/env.ts` validates the environment with zod at boot and is the only place variables are read. A variable is declared there, in `.env.example` and, when tests use it, in `.env.test`.
**Reason.** A missing or malformed value fails immediately with a readable message, and the schema holds nothing speculative.

## 6. Unit, component and integration tests are separate Vitest projects

`*.test.ts` is unit, `*.test.tsx` is component (jsdom), `*.integration.test.ts` is integration. `pnpm test` runs unit and component; `pnpm test:integration` runs the third one file at a time after migrating the test database. CI runs all.
**Reason.** A fresh clone has no database, so the default command needs none, and integration files share one database and cannot run in parallel.

## 7. The test database is emptied per file by truncating every table

Integration tests that write data call `resetDb()`, which truncates every table found in the Postgres catalog and refuses to run unless the database name ends in `_test`.
**Reason.** Reading the table list from the catalog needs no change when models change, the name check protects the development database, and truncation works with code that opens its own transactions.

## 8. Readiness is a separate endpoint from liveness

`GET /api/ready` runs `SELECT 1` and returns `503`, with no error details, when the database does not answer.
**Reason.** A database outage should take an instance out of rotation without getting it replaced, which needs the two questions asked separately.

## 9. UI primitives are added only when a feature needs them

`src/components/ui/` holds only the shadcn primitives that something uses and is composed, not edited.
**Reason.** An unused component is untested code, and adding it with its consumer shows what the feature needs.

## 10. Light and dark themes follow the system and never flash

`next-themes` sets a `dark` class on `<html>` before hydration, defaulting to the system setting. All colours are CSS variables with a value per theme, and the toggle renders both icons and lets CSS pick one.
**Reason.** A returning visitor never sees the wrong theme first, and server and client render the toggle identically.

## 11. Component tests include an accessibility check

Component tests render in jsdom with Testing Library and run axe on new UI. jsdom is used only in this project.
**Reason.** Interaction and markup regressions are cheap to catch here, and server code is tested in a real Node environment. axe covers markup rules, not visual contrast, so contrast is also checked by hand.

## 12. Import order is owned by Prettier

Prettier's import-sorting plugin orders imports and ESLint's `import/order` is off.
**Reason.** Two tools sorting the same lines disagree on edge cases.

## 13. Email is sent over SMTP

`sendEmail` delivers through an SMTP connection URL: a local mail catcher in development and the chosen provider in production. Templates are typed functions that return subject, HTML and text. A message the server refuses is kept in an outbox table and tried again by `pnpm email:retry`, up to 8 attempts, after which it stays for a person to look at. `SMTP_URL` is optional: without it every message is kept in the outbox as unsent, one warning is logged at the first call, and nothing is retried.
**Reason.** Every provider accepts SMTP, so changing provider is configuration, and plain functions need no templating dependency. The outbox means a mail outage loses no notice. SMTP does not report bounces.

## 14. A verified email address is required before sign-in

Email-and-password accounts cannot sign in until the emailed link is used. Sign-up and password reset answer identically whether or not the address is registered, and the mail send is never awaited in the response.
**Reason.** An unverified address may belong to someone else, and neither the answer nor its timing may reveal which addresses have accounts.

## 15. Passwords are checked by length, and auth rate limits live in the database

The minimum is 12 characters with no composition rules. Rate limits for auth endpoints are stored in the database.
**Reason.** Length is what resists guessing, and database-backed limits hold across instances where in-memory ones reset per instance.

## 16. A password reset ends every session, and sign-in checks only that a password was entered

Resetting a password revokes all the user's sessions. The sign-in form checks that a password was typed; the length rule applies where passwords are chosen.
**Reason.** Revoking removes anyone holding the old password, and a rule applied only when setting a password can never lock out an existing user.

## 17. Access is checked on the server; the proxy only redirects early

`requireUser` and `requireRole` run inside every protected page, route and action. `proxy.ts` only checks that a session cookie exists and redirects signed-out visitors. A signed-in user without the role gets a 404.
**Reason.** A cookie proves nothing and a matcher can miss a route, so the check that counts sits next to the data.

## 18. The header reads the session in the browser

`UserMenu` calls `authClient.useSession()` and reserves its space while loading.
**Reason.** Reading cookies in the server-rendered header would make every page dynamic. The sign-in links or the user's name appear a moment after the page.

## 19. End-to-end tests drive a production build with real email

Playwright runs against `next build` output on its own port and build directory, with real SMTP into the mail catcher, whose HTTP API the tests read links from. Each test gets a new user and its own client address.
**Reason.** Only a browser test exercises form, API, email, link, cookie and guard together, and a user and address per test need no cleanup and keep the auth rate limiter from coupling tests.

## 20. Prices are stored as whole cents

`Product.priceCents` is an integer; `formatPrice` is the only place that turns it into text.
**Reason.** Integer arithmetic is exact, and a decimal column would reach client components as an object needing conversion at every use. Another currency would need a currency column.

## 21. Category and type are enums, sizes are labels, and stock belongs to the size

`Category` and `ProductType` are database enums, each with a slug and label in one typed table. A product's sizes are rows with a text label and their own stock; colours are display options with no stock.
**Reason.** Nothing edits categories at runtime, shoes use numbers where clothes use letters, and a customer buys a size, so stock must be counted per size for the oversell guard to be correct.

## 22. The sample catalog is committed fixtures

The seed script and 14 optimised product photos (about 0.8 MB) live in the repository with a credits file. The database stores an image URL, so uploaded images sit beside them without a schema change.
**Reason.** A fresh clone has a working shop offline, and tests and CI never depend on an outside image host.

## 23. Catalog pages render per request

The home page, shop and product pages read the database on every request; a page that reads the database calls `connection()` before its first query.
**Reason.** Stock must be current, a page that reads the database at build time freezes what it found, and the build then needs no database.

## 24. Filters, search, sort and page live in the URL

The shop's state is the query string, read by one set of parsers on server and client. Values are readable slugs, several categories or types can be chosen, unknown values are dropped, changing a filter returns to page 1, and controls are native checkboxes and a select.
**Reason.** A view can be shared, bookmarked and reloaded, a link and the controls cannot disagree, and native controls are accessible without extra code.

## 25. The cart is client state that holds ids, and the server prices it

The cart is a persisted store in `localStorage`; a line is a product id, a size and a quantity only. Whenever the cart is shown, name, image, price and stock are read from the server, and an unbuyable line is flagged and left out of the total. Stored data is validated with zod and dropped if invalid. The cart empties when a different person signs in; a visitor who signs in keeps theirs.
**Reason.** Guests shop without an account, a stored price can never be stale or edited, and the total always comes from what the shop charges. The cart does not follow a shopper to another device.

## 26. The email address is the account's identity, and security changes notify the owner

A user can change name and password and delete the account, never the email. Changing the password needs the current one, can end other sessions, and emails the owner a notice with a reset link. Deleting needs the password again, or a recent session for Google-only users. Both password-checking endpoints allow 5 attempts a minute.
**Reason.** Sign-in, verification and reset all rest on the address, and a change-of-email flow is a way to take an account over.

## 27. Saved addresses are validated by country rules, with no outside service

A user keeps up to 3 addresses with one default. One table of country rules (postal code format and example, regions, whether a region is required) is shared by form and server. Phone numbers are checked per country with `libphonenumber-js` and stored in international form. "At most one default" is enforced by the database, and a per-user lock serialises concurrent requests against the limit.
**Reason.** An undeliverable parcel costs more than a form asking the right things, identical rules in browser and server cannot disagree, and no paid autocomplete provider is needed.

## 28. Stock is taken by the database, inside one transaction

Placing an order reads prices and stock in one transaction and takes stock with an update that succeeds only while `stock >= quantity`. If any line fails the transaction rolls back and the response names each line and what is left. Lines are locked in a fixed order. The browser sends product ids, sizes and quantities only.
**Reason.** A check followed by a write lets two buyers oversell, a condition in the UPDATE makes the database the judge, and a fixed lock order prevents deadlocks.

## 29. An order is a copy, its totals are whole cents, and a repeated request is the same order

An order stores each item's name, size, image and unit price and the delivery address as at purchase. Shipping is a flat $5.00, free from $75.00, defined in one file; prices include tax. The database checks total = subtotal + shipping. Each checkout attempt has one key and a repeated request returns the existing order. Order numbers are random, readable codes such as `CS-7K2M9QXD`.
**Reason.** Products and addresses change and disappear while an order is a record of a sale, a key stops double clicks and retries from making two orders, and random numbers reveal no volume.

## 30. Only signed-in users check out, and the payment method is stored on the order

Checkout needs an account; a visitor is sent to sign in and the cart waits. The order stores its payment method, card or cash on delivery; another method is a new value and a branch in checkout.
**Reason.** An account provides saved addresses, history and cancelling without guest-lookup tokens.

## 31. Orders follow fixed statuses, and deleting an account keeps orders without personal details

An order moves pending, confirmed, shipped, delivered, or is cancelled before shipping, as one table of allowed moves. A customer can cancel only while pending, restoring stock once however often it is asked. A database trigger on the user table refuses to delete an account with a pending, confirmed or shipped order, and otherwise replaces name, phone and address on its orders and clears the link to the user; the account page says why in words before the request is made.
**Reason.** An order on its way needs its address, sales records must be kept while a person may ask to be forgotten, and the rule holds for every way a user can be deleted. The status guard stops stock being restored twice.

## 32. A card order exists before it is paid, and holds its stock

A card order is made like a cash order, in one transaction that takes stock, starting pending and unpaid; then the shopper is sent to pay on a Stripe Checkout session that closes after about half an hour. An order that does not end in a payment (expiry, cancel, provider unreachable) is cancelled and its stock returned. Payment status is kept apart from order status. A card order whose events never arrive is settled by asking the provider for the session's state.
**Reason.** Creating the order after payment lets two people pay for the last item, and holding stock first reuses the transaction, idempotency key and cancel logic of cash orders.

## 33. Stripe events are applied once, and a payment after cancellation is refunded

The webhook verifies the signature over the raw body first. Each event id is stored with its effects in one transaction, a lock on the id serialises copies, and the order row is locked while changed. A payment confirms the order only if the session is paid and amount and currency match; a mismatch is logged and never accepted. A payment for a cancelled order is recorded and refunded, and that event is marked handled only after the refund succeeds. Other events are ignored.
**Reason.** Stripe delivers at least once and re-sends after any error, and without the locks a payment and an expiry could leave an order both cancelled and paid.

## 34. Card payments use Stripe's hosted page, and payment state comes only from Stripe

The shopper pays on a Stripe-hosted page, so card data never reaches the app. The session is built from the order's own names and prices with the order number as reference; asking again returns the same session ("Pay now" does this). The order page says "Confirming your payment" and re-asks until the order is marked paid; the address (`?paid=1`) never makes an order look paid. Cancelling an unpaid card order closes its session. The confirmation email is sent when the order is paid. Product images are sent to Stripe only when the site is on https.
**Reason.** A hosted page keeps the app out of card-data rules, and what is charged is what was shown and stored.

## 35. Admins are made by an operator's command, and everyone else sees a 404

An account becomes admin only when an operator runs `pnpm admin:grant <email>` against the database; the account must exist with a verified email. `admin:revoke` refuses to remove the last admin unless forced. Every admin page checks the role on the server and a non-admin gets the same "not found" as a missing page. The client role only decides whether the "Admin" link shows.
**Reason.** If the app can create admins, a flaw in the app can too; database access is already the real boundary of trust.

## 36. Every admin change is recorded in the same transaction

An audit entry says who did what to which record in a sentence and is written in the change's transaction. The actor is stored as text (name and address at the time), so it survives account deletion; operator commands are recorded as the operator. Admins read the log; nothing in the app changes it.
**Reason.** "Who changed this?" must always have an answer, and a change cannot exist without its record.

## 37. Admins move orders along fixed steps, and a refund that fails stays owed

Admins confirm, ship, deliver or cancel through one function that both the screen and the server use. A card order is confirmed only by payment; delivering a cash order marks it paid. Cancelling restores stock, closes an unpaid card order's payment page and refunds a paid one. The cancel is saved first; if the refund fails the order stays cancelled with payment still `paid`, shown as a refund owed with a Retry button, and a stable idempotency key makes the refund happen once. Each step locks the order, writes its audit entry in the same transaction and emails the customer afterwards; a mail failure is logged and not retried.
**Reason.** A free status dropdown lets a delivered order go back to pending, and keeping the refund outside the transaction means a provider outage never rolls back a cancel.

## 38. A stale form cannot overwrite a sale, and deleting a product is for good

The product form remembers each size's stock as loaded. A save writes a size's stock only if the admin changed it and only if it is still what the admin saw (compare-and-set); otherwise the whole save is refused and the admin told to reload. A size is identified by its label and is never renamed. The audit entry lists exactly what changed and a save that changes nothing writes nothing. Deleting removes the product with its sizes and colours after confirmation; orders keep their copy and carts show it as unavailable.
**Reason.** Every sale changes stock, so writing the loaded number would undo purchases made while the form was open, and an "archived" flag would need a filter in every catalog query.

## 39. Photos go straight to S3 with a signed form that S3 enforces

An admin asks for an upload form per photo; the app picks the key and signs a POST limiting size to 1 byte to 5 MB and the exact content type. The browser first redraws each photo at no more than 2000 pixels on a side, which drops its metadata, and then posts it to the bucket directly. A key coming back is trusted only after the object is read: it must exist, be within the limit and begin with the bytes of a JPEG, PNG or WebP. Development and tests run against an S3-compatible server, not a mock.
**Reason.** A signed POST makes S3 refuse oversize files, the browser's reported type and name are claims, and a mocked client would prove nothing about the limits.

## 40. A file goes when nothing needs it, and an order's picture is something an order needs

Photos are saved with the product in one transaction, after the objects are checked. A removed photo, or one of a deleted product, has its file deleted after the change is saved, unless a placed order still shows it. The sample catalog's pictures belong to the app, have no key and are never deleted. A save listing a photo the product no longer has is refused whole.
**Reason.** Deleting a file an order shows would break that order's thumbnail, and deleting after commit means a failed deletion never undoes a save. Photos of sold products stay in storage.

## 41. Unused files are swept by a command, and a file stops being attachable before it can be swept

`pnpm storage:sweep` deletes photo files older than 24 hours that no product and no placed order refers to, with a dry-run mode, run or scheduled by an operator. A just-uploaded file can be attached to a product for 12 hours only.
**Reason.** Checking references and deleting are two steps, and an attach window shorter than the sweep's wait means a file the sweep can take is already too old to attach, so no lock is needed.

## 42. Lists sort through the address, on a fixed list of columns

Admin lists take `sort` and `dir` parameters read on the server against a fixed column list per table; anything else uses the default. The query maps columns to fields and adds the row id as the last tie-breaker. The table is a server component with plain links in its headings.
**Reason.** Filter, page and sort share one source of truth that survives reload and works without scripts, a client-side table could only sort one page, and named columns keep visitor text out of the query.

## 43. The demo buttons sign in as ordinary seeded accounts

The seed creates a demo shopper and a demo admin with a fixed, public password, and the sign-in page offers two buttons that sign in as either through the normal path. Both are ordinary users with no flag, no read-only rules and no special sign-in. Nothing is mailed to addresses ending in `.example`.
**Reason.** A visitor sees the admin side working, and special rules for one kind of account add a code path to every admin action.

## 44. A nonce-based CSP, and Google Analytics only after consent

The proxy gives every page request a fresh nonce and a Content-Security-Policy that allows scripts only with it, forbids framing and plugins, and allows connections only to the site, the photo bucket and, when configured, Google Analytics. The consent banner offers "Essential only" and "Allow analytics" as equal choices; Google Analytics 4 loads only after the second, the choice lives in a first-party cookie, and withdrawing it removes the analytics cookies and stops the script. Every page renders per request because the nonce changes with each response; styles still allow inline rules because the framework writes style tags.
**Reason.** A strict policy is the second line of defence against script injection, and analytics is the one third-party script that consent must gate; it provides funnels and conversions that self-hosted events or CloudWatch RUM do not.

## 45. The default AWS topology, written as code and applied on demand

One ARM EC2 server (`t4g.micro`) that runs the app and PostgreSQL as two containers, behind CloudFront, with a private S3 bucket read through its own CloudFront address. It is a Pulumi program in `infra/`, and the server's security group accepts web traffic only from CloudFront. There are two environments, local and production. CI runs browser tests against a production build with real services; in production a migration runs before the new version starts, and if it fails the running version is left alone. Main is deployed when CI passes, by a workflow that signs in to AWS with a short-lived OIDC token where allowed and a deploy-only key where not; the region is `eu-north-1`; a repository variable switches deployment off when the stack is not running. Without a domain the site uses its CloudFront address. Photos have their own CloudFront address so the bucket stays private.
**Reason.** A demonstration shop has little traffic, so a managed database, a load balancer and a NAT gateway would cost several times what the shop needs. One server costs about 12 USD a month ([costs.md](costs.md)) and the app and the database fit its 1 GB with room to spare (about 600 of 900 MiB, measured). The price is no failover, no managed backups (a daily disk snapshot is the backup) and a few seconds of downtime at each deploy; the database lives on the server's disk, so the machine is never replaced by a change to its image or start-up script. The stack keeps no stored credentials, least-privilege roles, migrations before code and a budget alert, and is applied when needed and removed with `pulumi destroy`.

## 46. Search engines see the catalog, not the private areas or every filter

`robots.ts` and `sitemap.ts` publish the crawl rules and the public pages (home, shop, legal pages, every product). Admin, account, cart, checkout and sign-in screens are in robots.txt and carry `noindex`. Every shop view has the canonical address `/shop`, and each product its own. The site address comes from `NEXT_PUBLIC_APP_URL` through `metadataBase`.
**Reason.** Filters multiply one list into near-duplicate URLs, and only `noindex` keeps a linked private URL out of results. Pages without a product photo share without a picture; the sitemap is a single file, up to 50,000 URLs.

## 47. Configuration follows the Twelve-Factor rules, and a test keeps its copies in step

Configuration is environment variables, one per value, read only through `env`; secrets are in the stack's encrypted configuration, written to root-only files on the server, and only throwaway values are committed. One image is built and released everywhere; only public build values are build arguments. ESLint forbids `process.env` outside an allowlist, and `src/env.test.ts` fails when `.env.example`, `.env.test` or the production wiring drift from the schema.
**Reason.** The variable list exists in several places and drift shows up only as a failed deploy. The test reads `src/env.ts` and `infra/compute/service.ts` as text, and checks that a variable is wired, not that it sits in the right group.

## 48. End-to-end tests start from a signed-in user and wait for hydration

A test that needs a user writes the verified user to the database, grants admin through `grantAdmin` when asked, and signs in over `/api/auth/sign-in/email`. Only specs about signing up use the form and the email link. A full page load waits for `HydrationMarker`, an attribute the root layout sets once React has taken over; no test waits for `networkidle`.
**Reason.** Signing up through the form costs seconds and a mail round trip per test, and the marker is a fact about the page where `networkidle` is a guess about the network. After a click that loads a new page, a test calls `hydrated(page)` before using a client component.

## 49. The shopping assistant is optional, keeps signed-in chats, and its tools are narrow

A chat widget answers questions about the catalog and, for a signed-in shopper, about their own orders. It runs on the Vercel AI SDK with Gemini, and exists only when `AI_PROVIDER` is set (`google`, or `mock` for tests and demos); otherwise the widget is not rendered and the chat route answers 404. Catalog and order tools only read, through the existing queries, with the user taken from the session and only status, items and totals sent to the provider. Cart tools have no server side: they run in the browser through `add(item, quantity, limit)` with fresh stock. A signed-in shopper's chats are one `Conversation` row each with the messages as JSON, filtered by user id, the newest 20 kept, deletable, and removed with the account; a visitor's chat is not stored. Requests are limited per user, or per IP when signed out, in `RateLimit`, and capped in history, message length, output tokens and tool steps. The privacy policy names the provider and what it receives.
**Reason.** An optional feature costs and sends nothing until switched on, and narrow tools with session-derived ownership and tool results treated as data bound what a prompt injection can reach. The per-shopper limits bound one shopper's cost, and a cap of 2000 requests a day across everyone bounds the total; a spend cap in the provider's console remains the last line.

## 50. The upkeep is the app's own image, run by a timer on the server, and failures are read in the log

`maintenance.mjs` (bundled from `scripts/maintenance.ts`, shipped in the app image beside `seed.mjs`) settles card orders whose events were lost, retries unsent email, sweeps unused photos and deletes stale rows. A systemd timer on the server runs it every 30 minutes as a one-off container of the app image, with the same network and secrets as the app. A step that throws is logged and the run exits non-zero, and `journalctl -u shop-maintenance` shows it. The app's log goes to one CloudWatch log group (14 days). After each finished run the timer puts a point on a metric, and an alarm fires when two hours pass without one, so a missing, stopped or failing timer is noticed. Payment, webhook, refund and email failures each have a metric filter on the log and an email alarm; each failure has a section in `docs/runbooks.md`.
**Reason.** The database is reachable only from the server, and the app's own image already has the address and the secrets, so nothing else needs a copy of them. A timer costs nothing and needs no scheduler service. A missing timer cannot report its own absence, so the alarm counts the missing reports.

## 51. A shopper's devices are listed by id, and the session tokens stay on the server

The settings page lists the open sessions with the device, address and time, and signs one or all of the others out. The browser receives a session id; the action looks the token up among the signed-in user's own sessions and revokes it through Better Auth, so another user's session is "not found".
**Reason.** A session token is the credential itself, so it is never sent to the page, and looking it up by id in the caller's own list makes ownership the only way to reach it.

## 52. The phone and Firefox runs are for CI

The end-to-end suite runs desktop Chromium with four workers locally. In CI it also runs the shopper journeys on a phone viewport and in Firefox (`E2E_ALL=1` adds them locally). The test containers are started by `pnpm compose:test` without the development database and without restart policies, and are stopped with `pnpm compose:down`.
**Reason.** Each extra browser multiplies the memory and time of a run on a laptop, and the cross-browser check is only needed before a merge.

## 53. Log lines carry no email addresses

`logger` replaces anything shaped like an email address with `[email]` in the line it writes.
**Reason.** Errors from the mail server and the database can quote the address they failed on, and one rule at the single place logs are written covers every call site.

## 54. A daily disk snapshot, and rollback by hand

The one-server stack has no automatic rollback. A bad release is rolled back by making the previous image the live one. A lifecycle policy snapshots the server's disk every day and keeps seven; a copy by hand is still taken before a risky change (`docs/runbooks.md`).
**Reason.** A demonstration shop has few releases, so a health-based automatic rollback would add parts that nothing yet needs. The database is on the disk, so a daily snapshot is the cheapest backup that survives a lost disk (a snapshot is billed by the changed blocks, a few cents a month at this size).

## 55. Data access is Prisma, over the `pg` driver, with versioned migrations

All database access goes through one Prisma client (`src/lib/db/client.ts`, built on `@prisma/adapter-pg`); the schema is `prisma/schema.prisma`, every change is a committed migration in `prisma/migrations`, and the generated client is not committed. Raw SQL appears only where a statement must be atomic or locked (the rate limit, the advisory lock behind the address limit, `FOR UPDATE` on orders and the guarded stock update).
**Options.** Prisma; a query builder over `pg` with hand-written migrations; an ORM that maps classes to tables.
**Reason.** One typed schema gives typed queries and migrations that the deploy runs before the new version starts (decision 45). Its generated types make an unrelated column change fail the type check. Raw SQL stays available for the few statements that need it.

## 56. Email is sent with nodemailer over SMTP, through an outbox

`sendEmail` in `src/lib/email/mailer.ts` builds a nodemailer transport from `SMTP_URL` and sends a stored outbox row; a failed send stays in the outbox and the upkeep retries it. Without `SMTP_URL` mail is only kept in the outbox. Locally it lands in Mailpit.
**Options.** nodemailer over SMTP; a provider's own HTTP SDK; a provider's queue service.
**Reason.** SMTP keeps the provider swappable (Mailpit locally, any SMTP service in production) with no provider SDK in the app, and the outbox keeps a message when the provider is down.

## 57. Hosting is one EC2 server behind CloudFront, written in Pulumi

The app and PostgreSQL run as two containers on one `t4g.micro` EC2 server in `eu-north-1`; CloudFront is the only way in (the security group accepts only its addresses); photos sit in a private S3 bucket behind a second CloudFront address; the whole stack is a Pulumi program in `infra/`, written in TypeScript like the app. Decision 45 gives the topology and its price.
**Options.** One EC2 server (chosen); managed database, containers and a load balancer (about 91 USD a month against about 12); a larger server (`t4g.small`, kept as the step when memory runs out). For the code: Pulumi in TypeScript, or a template language such as CloudFormation.
**Reason.** The cost ceiling is about 15 USD a month and the load is a demonstration's. Pulumi lets the infrastructure share the app's language and tooling, and `pulumi preview` shows what a change does.

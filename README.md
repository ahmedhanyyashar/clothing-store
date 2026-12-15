# Clothing Store

An online clothing store built end to end with Next.js and TypeScript: a shop, accounts, checkout with Stripe, an admin area, photo uploads to S3, and the AWS infrastructure and delivery pipeline that run it. The repository was assembled one reviewed pull request at a time, and each change ships with its tests and documentation.

<p>
  <img src="docs/screenshots/home.png" alt="The home page" width="49%">
  <img src="docs/screenshots/admin-dashboard.png" alt="The admin dashboard with revenue, best sellers and low stock" width="49%">
</p>
<p>
  <img src="docs/screenshots/product.png" alt="A product page" width="49%">
  <img src="docs/screenshots/admin-orders.png" alt="The admin order list, sorted by total" width="49%">
</p>

**Demo:** the shop runs at [d1rvmfi6e4uyu4.cloudfront.net](https://d1rvmfi6e4uyu4.cloudfront.net); use "Use the demo shopper" or "Use the demo admin" on the sign-in page. Watch the [70-second demo](docs/demo/demo.mp4) (a shopper buys a tee, an admin confirms the order), see the [screenshots](docs/screenshots), or run it locally: `pnpm db:seed` loads the demo data first.

## What it demonstrates

- **A checkout that cannot oversell or double-charge.** Stock is taken with a guarded update inside one transaction, orders are idempotent, and a payment is believed only when Stripe's signed webhook says so.
- **An admin area with an audit trail.** Orders move through enforced statuses, refunds survive Stripe failures, product edits are checked against the stock the admin saw, and every change is logged in the same transaction.
- **Uploads that never touch the app server.** Photos go straight to S3 with a signed form that S3 itself enforces, and are checked again by their first bytes.
- **Security and privacy built in.** A nonce-based Content-Security-Policy, server-side access checks on every page and action, consent before any analytics, and legal pages that describe what the shop really stores.
- **Infrastructure and delivery as code.** A one-server AWS stack (Pulumi), a container image per commit, migrations before every rollout that leave the running version alone if they fail, and continuous delivery from GitHub Actions.
- **Quality checked by machines.** Unit, component, integration and browser tests, an accessibility scan of every page, Lighthouse in CI, and structured logs.

## Architecture

```mermaid
flowchart LR
  Browser --> CF[CloudFront]
  subgraph EC2["One EC2 server"]
    App["Next.js container"] --> DB[("Postgres container")]
  end
  CF --> App
  App --> S3[("S3 photos")]
  Browser -- "signed upload" --> S3
  Browser --> CFP["CloudFront (photos)"] --> S3
  App --> Stripe
  GH["GitHub Actions"] -- "build, migrate, roll out" --> ECR --> App
```

The server accepts web traffic only from CloudFront, and Postgres is reachable only from the app container on the same machine. The stack costs about 12 USD a month ([docs/costs.md](docs/costs.md)). [infra/README.md](infra/README.md) has the full topology and how to apply and remove it.

## Stack

| Area            | Choice                                         |
| --------------- | ---------------------------------------------- |
| Framework       | Next.js (App Router), React, TypeScript strict |
| Styling         | Tailwind CSS 4, shadcn/ui (Radix), Lucide      |
| Authentication  | Better Auth: email and password, Google        |
| Email           | Nodemailer over SMTP, Mailpit locally          |
| Payments        | Stripe Checkout and signed webhooks            |
| Database        | PostgreSQL 16, Prisma 7                        |
| Photos          | S3 with signed uploads, a stand-in locally     |
| Configuration   | Environment validated at startup (zod)         |
| Package manager | pnpm                                           |
| Linting         | ESLint (Next.js config) and Prettier           |
| Tests           | Vitest, Testing Library, axe                   |
| Git workflow    | Husky, lint-staged, commitlint                 |
| CI              | GitHub Actions                                 |

## Getting started

Requires [Node.js](https://nodejs.org) 24, [pnpm](https://pnpm.io) 12 (`corepack enable` picks up the pinned version) and [Docker](https://www.docker.com).

```bash
pnpm install
cp .env.example .env
pnpm compose        # starts the database, mail catcher and photo storage
pnpm storage:setup  # creates the photo bucket in the local storage
pnpm db:deploy      # applies the migrations to the development database
pnpm db:seed        # fills it with the sample catalog and the demo accounts and orders
pnpm dev
```

`pnpm build` also needs a `.env`: for a local build without the services, copy `.env.test` to `.env` (`cp .env.test .env`).

The app runs on http://localhost:3000. Edit `.env` first: set `BETTER_AUTH_SECRET` (`openssl rand -base64 32`) the Google credentials and, for card payments, the Stripe test keys (see Environment variables below, the comments in `.env.example` and Payments below).

| Endpoint          | Meaning                                                        |
| ----------------- | -------------------------------------------------------------- |
| `GET /api/health` | Liveness: the process is running                               |
| `GET /api/ready`  | Readiness: the database answers (`503` with no details if not) |

## Environment variables

[`src/env.ts`](src/env.ts) is the source of truth: it validates every variable with zod when the app boots, so a missing or malformed value stops the start with a readable error (decision 5). [`.env.example`](.env.example) is the template for a local `.env`.

### Where values come from

| Place                 | Source                                                                                                    |
| --------------------- | --------------------------------------------------------------------------------------------------------- |
| Local development     | `.env`, copied from `.env.example` (gitignored)                                                           |
| Tests and CI          | `.env.test`, committed because it holds only throwaway values; CI copies it to `.env`                     |
| Container image build | `Dockerfile` placeholders, plus build arguments for the `NEXT_PUBLIC_*` and `S3_*` values the build reads |
| Production (AWS)      | `infra/compute/server.ts`: values and secrets written to root-only env files on the server                |

The image is built once and the same image runs in production. Only the public values the build reads (`NEXT_PUBLIC_*`, inlined into the browser bundle, and `S3_*` for the photo host in `next.config.ts`) are build arguments, passed by `deploy.yml` from the values infra exports, so they match the runtime values. Everything else is a placeholder in the build stage only and arrives when the container starts; the runtime stages do not inherit it, and `.dockerignore` keeps `.env` files out of the build.

### Variables

| Variable                       | Required | Secret | Production source         | Purpose                                                         |
| ------------------------------ | -------- | ------ | ------------------------- | --------------------------------------------------------------- |
| `NEXT_PUBLIC_APP_URL`          | yes      | no     | plain, and build argument | Public URL of the app                                           |
| `NEXT_PUBLIC_GA_ID`            | no       | no     | build argument            | Google Analytics ID; no analytics code without it               |
| `NEXT_PUBLIC_POSTHOG_KEY`      | no       | no     | build argument            | PostHog project key; no visitor analytics code without it       |
| `NEXT_PUBLIC_POSTHOG_HOST`     | no       | no     | build argument            | Where PostHog events go; defaults to the EU region              |
| `NEXT_PUBLIC_POSTHOG_REPLAY`   | no       | no     | build argument            | `1` records sessions with all text and inputs masked            |
| `DATABASE_URL`                 | yes      | yes    | secret                    | PostgreSQL connection                                           |
| `SMTP_URL`                     | no       | yes    | secret, or unset          | Outgoing email; without it mail is kept unsent in the outbox    |
| `EMAIL_FROM`                   | yes      | no     | plain                     | Sender address                                                  |
| `BETTER_AUTH_SECRET`           | yes      | yes    | secret                    | Signs and encrypts sessions and tokens (32+ characters)         |
| `GOOGLE_CLIENT_ID`             | no       | no     | plain, or unset           | Google sign-in; the button shows only when both are set         |
| `GOOGLE_CLIENT_SECRET`         | no       | yes    | secret, or unset          | See above                                                       |
| `STRIPE_SECRET_KEY`            | yes      | yes    | secret                    | Stripe API key                                                  |
| `STRIPE_WEBHOOK_SECRET`        | yes      | yes    | secret                    | Verifies Stripe webhook signatures                              |
| `STRIPE_API_URL`               | no       | no     | unset                     | Points at `stripe-mock` instead of Stripe (tests)               |
| `S3_BUCKET`                    | yes      | no     | plain, and build argument | Product photo bucket                                            |
| `S3_REGION`                    | yes      | no     | plain, and build argument | Bucket region                                                   |
| `S3_ENDPOINT_URL`              | no       | no     | unset                     | S3-compatible stand-in (local and tests)                        |
| `S3_ACCESS_KEY_ID`             | no       | yes    | unset (task role)         | Static credentials; without them the SDK uses the AWS chain     |
| `S3_SECRET_ACCESS_KEY`         | no       | yes    | unset (task role)         | See above                                                       |
| `S3_PUBLIC_URL`                | no       | no     | plain, and build argument | Where browsers fetch photos (CloudFront in production)          |
| `AI_PROVIDER`                  | no       | no     | unset (assistant off)     | `google` or `mock`; the shopping assistant exists only when set |
| `AI_MODEL`                     | no       | no     | unset                     | Gemini model name; defaults to `gemini-2.5-flash`               |
| `GOOGLE_GENERATIVE_AI_API_KEY` | no       | yes    | unset                     | Gemini API key, needed when `AI_PROVIDER` is `google`           |

### Read outside `src/env.ts`

Only a few places read `process.env` directly, each for a reason:

- `next.config.ts` and `prisma.config.ts` run before or outside the app.
- `playwright.config.ts`, `e2e/support` and `scripts/screenshots.ts` read test tooling settings: `CI`, `MAILPIT_URL`, `BASE_URL` and `NEXT_DIST_DIR`; `scripts/demo-video.ts` also reads `OUT_DIR`.
- `NODE_ENV` is set by Node and Next.

## What the shop does

A short list; [docs/features.md](docs/features.md) has the detail of each.

- **Shop and cart:** filter, search and sort in the URL; a cart in the browser that the server prices.
- **Accounts:** verified email or Google sign-in, saved addresses, order history.
- **Checkout and payments:** card (Stripe) or cash on delivery, with stock held from the moment the order is made.
- **Admin:** a dashboard, sortable order and product lists, order handling with refunds, product editing with photos, an audit log.
- **Demo mode:** demo accounts and 72 sample orders (`pnpm db:seed`), with a demo admin.
- **Privacy and security:** legal pages, cookie consent, a Content-Security-Policy.

## Infrastructure and deployment

- **`Dockerfile`** builds two images from one commit: the app (a Next.js standalone server) and a one-off migration job (`--target migrate`).
- **`infra/`** is the AWS setup as a Pulumi program: one ARM EC2 server running the app and Postgres as two containers behind CloudFront, a private S3 bucket for photos served through its own CloudFront address, an image registry, two alarms, and a monthly budget alert. [infra/README.md](infra/README.md) shows the topology, the cost, and how to apply and remove it.
- **Deploy** is continuous delivery to production (`.github/workflows/deploy.yml`): when CI passes on `main`, the commit that passed is built, its migration runs first (and stops everything if it fails), the server restarts the app on the new image, and the workflow checks the site answers. There are two environments, local and production. A repository variable, `DEPLOY_ENABLED`, switches it on and off so merges do not deploy to a stack that is not running. GitHub signs in to AWS either with a short-lived token for this repository and environment, or (where an organisation forbids that, as for this account) with the key of a deploy-only user kept as a secret.
- **Images and scans:** CI builds both images and scans them with Trivy, failing on a fixable high or critical advisory; the deploy attaches a CycloneDX list of each image's contents to its run; `.github/workflows/security.yml` runs CodeQL, a production dependency audit and a secret scan on pushes and weekly; every image reference carries a digest (`pnpm check:images`).
- **The demo data** reaches the production database, which can only be reached from inside the network, through a second manual workflow (`.github/workflows/seed.yml`): it runs the app's own task once with the seed, which the image carries as a single bundled file.

## Limits

The shop is version 1 of a brief, and some limits are deliberate: one currency (USD) and one language, no tax, invoices or returns, a cart per browser, no second factor for admins, no preview deployments, one small AWS environment served on its CloudFront address, and the email of an account cannot change. [docs/backlog.md](docs/backlog.md) lists each with its reason, and the open work.

## Quality

### Testing

Unit tests (`*.test.ts`) need nothing running. Component tests (`*.test.tsx`) render React in a simulated browser and include an accessibility check with axe. Integration tests (`*.integration.test.ts`) use the real test database from `pnpm compose:test`, run one file at a time, and have their migrations applied automatically before the run. End-to-end tests (`e2e/*.spec.ts`) drive a real browser through sign-up, email verification, sign-in, password reset and browsing the sample catalog against a production build, reading the emails from Mailpit. They need `pnpm compose:test` running (the test database, mail catcher, payment stand-in and photo bucket, not the development database) and, the first time, `pnpm exec playwright install chromium`. Locally they run four at a time in Chromium; CI also runs the shopper journeys on a phone viewport and in Firefox (`E2E_ALL=1` adds them locally, after `pnpm exec playwright install firefox`). Stop the containers with `pnpm compose:down`. They use the test database, so do not run them at the same time as the integration tests.

### Quality gates

Locally, a pre-commit hook lints and formats staged files, and a commit-msg hook enforces [Conventional Commits](https://www.conventionalcommits.org). CI runs lint, format, typecheck, unit, component, integration and end-to-end tests and a build on every pull request, and checks every commit message in it.

See [CONTRIBUTING.md](CONTRIBUTING.md) for the workflow, and [docs/decisions.md](docs/decisions.md) for the reasoning behind the main choices.

### Logs, errors and quality checks

- **Logs** are one JSON object per line (`logger` in `src/lib/logger.ts`), errors on stderr, so a log service reads them without parsing rules. Every error that escapes a page, a route handler or a server action is logged with its route and request by `onRequestError` (`src/instrumentation.ts`); alert on `"level":"error"`.
- **Accessibility:** component tests check each piece with axe, and `e2e/a11y.spec.ts` scans the public, account and admin pages (WCAG 2.1 A and AA) in a real browser.
- **Lighthouse** runs in CI against the production build with the sample catalog (`lighthouserc.json`). Accessibility and best-practices scores fail the job below a threshold; performance only warns, because a shared runner's timings are too noisy to gate on. The report is kept as a build artifact. `pnpm exec lhci autorun` runs it locally.

## Scripts

| Script                                      | Purpose                                                                                            |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `pnpm dev`                                  | Start the development server                                                                       |
| `pnpm build` / `pnpm start`                 | Production build, and serve it                                                                     |
| `pnpm lint` / `pnpm lint:fix`               | Check, or fix, lint errors                                                                         |
| `pnpm format` / `pnpm format:check`         | Write, or check, formatting                                                                        |
| `pnpm typecheck`                            | Generate route types and run `tsc`                                                                 |
| `pnpm test` / `pnpm test:watch`             | Unit and component tests, once or watching                                                         |
| `pnpm test:integration`                     | Integration tests (needs `pnpm compose:test`)                                                      |
| `pnpm test:e2e`                             | End-to-end tests in a browser (see Testing)                                                        |
| `pnpm compose` / `pnpm compose:down`        | Start the dev services, or stop every service                                                      |
| `pnpm compose:test`                         | Start the test database, mail catcher, Stripe stand-in and photo bucket                            |
| `pnpm db:generate`                          | Generate the Prisma client                                                                         |
| `pnpm db:migrate` / `pnpm db:deploy`        | Create and apply, or only apply, migrations                                                        |
| `pnpm admin:grant <email>` / `admin:revoke` | Make an account an admin, or take it away                                                          |
| `pnpm storage:sweep [--dry-run]`            | Delete photo files nothing uses                                                                    |
| `pnpm payments:reconcile`                   | Settle card orders whose payment events never arrived                                              |
| `pnpm payments:check`                       | Open and expire a one-dollar Checkout Session to prove the Stripe key can take a payment           |
| `pnpm remote "<command>"`                   | Run a command on the server through Systems Manager (needs `INSTANCE_ID` and AWS credentials)      |
| `pnpm email:retry`                          | Send again the emails the mail server refused                                                      |
| `pnpm maintenance`                          | The scheduled upkeep: settle card orders, retry emails, sweep photos, delete stale rows            |
| `pnpm check:images`                         | Fail when an image in the Dockerfile, Compose file, workflows or `infra/` has no `@sha256:` digest |
| `pnpm check:owners`                         | Fail when `.github/CODEOWNERS` leaves a sensitive path without an owner                            |
| `pnpm test:provider`                        | Run the payment tests against Stripe test mode (needs the Stripe CLI and `STRIPE_TEST_SECRET_KEY`) |
| `pnpm db:seed`                              | Seed the database                                                                                  |
| `pnpm screenshots`                          | Take the pictures in `docs/screenshots` from a running, seeded copy                                |
| `pnpm demo:video`                           | Record the shopper and admin journey to `docs/demo/demo.webm` from a running, seeded copy          |
| `pnpm db:studio`                            | Browse the database                                                                                |

## Project structure

```text
src/app/          routes, layouts, error and not-found pages, route handlers
src/features/     one folder per feature with its server code and a components/ folder:
                  base: auth, catalog, address, consent; domain: cart, orders, payments;
                  composing: checkout, account, admin, assistant
src/components/   ui/ holds shadcn primitives, layout/ the page shell
src/lib/          code every feature shares: db, email, format, logger, csp, storage (S3 and photo uploads), utils
src/env.ts        the validated environment, the only place variables are read
scripts/          commands an operator runs (admin, storage, upkeep, screenshots) and the load test
src/proxy.ts      redirects for signed-out and signed-in visitors
src/test/         test helpers and global setup
prisma/           schema and migrations
docker/           local PostgreSQL (development and test databases) the mail catcher and a stand-in for the Stripe API
e2e/              end-to-end tests (Playwright)
docs/             requirements, decisions, features, backlog, runbooks, security review, screenshots, demo video
infra/            the AWS infrastructure (Pulumi), by tier
Dockerfile        the app image and the migration image
public/products/  sample product photos, with their credits
.github/          CI workflow, shared setup action, Dependabot, PR template
.husky/           Git hooks: lint-staged on commit, commitlint on message
```

## More documentation

- [docs/brief.md](docs/brief.md): the product, its users, scope and non-goals.
- [docs/requirements.md](docs/requirements.md): what the product must do, with acceptance criteria.
- [docs/domain.md](docs/domain.md): the glossary, entities, invariants and status rules.
- [docs/flows.md](docs/flows.md): the user journeys, with diagrams.
- [docs/architecture.md](docs/architecture.md) and [docs/standards.md](docs/standards.md): the structure and the rules for the code.
- [docs/decisions.md](docs/decisions.md): the reasoning behind the main choices, numbered.
- [docs/backlog.md](docs/backlog.md): open work and accepted boundaries.
- [docs/runbooks.md](docs/runbooks.md): what to do for each alert, and the release checklist.
- [docs/security-review.md](docs/security-review.md): the requirements and the OWASP chapters mapped to the code, with the findings.
- [docs/licences.md](docs/licences.md): the licences of the dependencies. The project itself is under the [MIT licence](LICENSE).
- [infra/README.md](infra/README.md): the AWS topology, cost, and how to apply and remove it.
- [CONTRIBUTING.md](CONTRIBUTING.md): the workflow and the conventions.

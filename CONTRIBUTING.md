# Contributing

## Workflow

1. Branch from an up-to-date `main`, named `<type>/<short-description>`, for example `feat/product-catalog`.
2. Keep the change small and focused: one concern per pull request, with its tests and documentation.
3. Open a pull request using the template. CI must pass.
4. Merge with **squash**, so `main` stays linear and each pull request is one commit.

## Commits

Commits follow [Conventional Commits](https://www.conventionalcommits.org), enforced by commitlint locally and in CI.

```text
<type>(<optional scope>): <imperative summary, lower case, no period>
```

Types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`. Explain the reason in the body when it is not obvious. The pull request title uses the same format, since it becomes the squashed commit.

## Before pushing

```bash
pnpm lint && pnpm format:check && pnpm typecheck && pnpm test && pnpm build
```

The git hooks are part of the workflow. Do not bypass them with `--no-verify`.

## Code conventions

- TypeScript is strict. `any` is an error and unused variables are errors unless prefixed with `_`.
- Import with the `@/` alias for anything under `src/`. Import order is enforced by Prettier.
- No `console.log`. `console.warn` and `console.error` are allowed.
- Tests sit next to the code as `*.test.ts(x)`.

## Engineering standards

The rules for writing, testing and changing the code. Each rule has a number and says how it is checked: **L** lint or type check, **T** test, **C** CI, **R** review. A rule that can be checked by a tool must be, so review is left for judgement. The structure these rules sit in is described in [docs/architecture.md](docs/architecture.md).

### 1. Structure

```text
src/
  app/            routes only: pages, layouts, route handlers
  features/<name>/
    components/   the feature's UI
    actions.ts    server actions
    queries.ts    reads
    <verb>.ts     one module per business operation (place, cancel, refund)
    validations.ts  schemas shared by browser and server
    *.test.ts(x)  tests beside the code they cover
  components/     ui/ (primitives) and layout/ (the page shell) only
  lib/            shared code that knows nothing of any feature
  test/           factories and setup shared by tests
e2e/              end-to-end tests
prisma/           schema, migrations, seed
docs/             product and engineering documents
infra/            infrastructure as code
```

- **S1 (R)** Code lives with the capability it serves. Something used by one feature stays in that feature; it moves to `lib/` only when a second feature needs it and it knows nothing about either.
- **S2 (R)** A file holds one cohesive thing and is named for it. No `utils`, `helpers` or `common` files that collect unrelated code.
- **S3 (L)** Imports use the `@/` alias, never long relative paths; relative imports are only for a neighbour in the same folder.

### 2. Dependencies

- **D1 (L)** `lib/` imports nothing from `features/`, `components/` or `app/`.
- **D2 (L)** Features depend on one another only as the table below allows, and the graph has no cycles.
- **D3 (L)** `components/ui/` imports nothing from the project except `lib/utils`.
- **D4 (L)** Nothing imports from `app/`.
- **D5 (L)** UI components (`.tsx`) never import the database client, a `queries` module or a business operation. They receive data as props or call a server action.
- **D6 (L)** Only `lib/db` creates a database client. Only `lib/email` sends mail. Only one module wraps each outside service (payment provider, storage, AI provider).
- **D7 (L)** Code reads configuration only through the validated environment module.

| Feature       | May use                                               |
| ------------- | ----------------------------------------------------- |
| **auth**      | `lib`                                                 |
| **catalog**   | `lib`                                                 |
| **address**   | `lib`, auth                                           |
| **consent**   | `lib`                                                 |
| **cart**      | `lib`, auth, catalog                                  |
| **orders**    | `lib`, auth, catalog, address, cart                   |
| **payments**  | `lib`, auth, orders                                   |
| **checkout**  | `lib`, auth, catalog, address, cart, orders, payments |
| **account**   | `lib`, auth, address, orders, payments                |
| **admin**     | `lib`, auth, catalog, address, orders, payments       |
| **assistant** | `lib`, auth, catalog, cart, orders, consent           |

The table is encoded in `eslint.architecture.mjs`, which reports every import that breaks D1 to D6 or S3; the table and that file change together. A need that the table forbids is solved by moving the composition up to a feature that may use both, not by loosening the table. Changing the table is an architecture decision.

### 3. The server boundary

Every request enters through a page, a server action or a route handler. Each one, in this order:

1. **B1 (T)** Checks who is asking, where access is limited, with the guard from `auth`. The proxy and client-side role checks are never the protection.
2. **B2 (L, T)** Validates all input with a schema. Nothing from the browser is trusted, including values a form already validated.
3. **B3 (T)** Calls one business operation or query and does nothing else of substance. Actions and handlers contain no business rules.
4. **B4 (T)** Returns a result the caller can show, not a raw error.

Further:

- **B5 (T)** Every query for a user's data takes the user id and filters by it; another person's record is "not found".
- **B6 (L)** Pages that read the database opt out of build-time rendering.
- **B7 (T)** Route handlers that are authenticated by signature verify it before reading the body as data.

### 4. Data

- **Q1 (L, T)** Money is an integer number of cents everywhere. Display goes through one formatter. No floating-point arithmetic on money.
- **Q2 (T)** A change that spans rows runs in one transaction. Stock moves only through a guarded update; competing writers lock rows in a fixed order.
- **Q3 (T)** An operation that can be repeated (place an order, apply a payment event, refund) is idempotent, and has a test that repeats it and a test that repeats it concurrently.
- **Q4 (R)** Calls to outside services stay out of transactions, except where a recorded decision says otherwise.
- **Q5 (C)** A schema change is a versioned migration committed with the code that needs it. Generated database client code is never committed.
- **Q6 (T)** An order copies what it needs (names, prices, address). It never reads them again from products or saved addresses.

### 5. Errors and logging

- **E1 (R)** An expected outcome (out of stock, not found, refused, already done) is a typed result, such as `{ ok: false, reason }`. An exception means a bug or a broken dependency.
- **E2 (R)** A message shown to a user says what happened and what they can do. It never contains an internal detail.
- **E3 (L)** Server code logs through the shared logger. No `console` calls outside scripts.
- **E4 (R)** A failure in secondary work (an email, a clean-up) is logged and never undoes the primary change.
- **E5 (T)** A figure or list that fails to load is an error, never an empty or zero value.

### 6. User interface

- **U1 (R)** Pages and components are server components unless they need state, effects or browser APIs.
- **U2 (L)** Forms use one form library and a schema from the feature's `validations`, are submitted without relying on browser validation, and show server errors in an element announced to assistive technology.
- **U3 (L)** Styling uses the design tokens and utility classes; no raw colours, so light and dark themes both work. Class names are joined with the shared helper.
- **U4 (R)** Shared primitives are used as supplied, without class overrides. Icon-only buttons have a title and an accessible name.
- **U5 (T)** Every interactive element has an accessible name; UI has an automated accessibility check.
- **U6 (R)** A success is confirmed with a toast; a failure or refusal stays inline next to what caused it.
- **U7 (L)** State that belongs in the address (filters, sort, page) is in the address, read with one parser on server and client.

### 7. Code shape

- **K1 (L)** Strict typing; no `any`; unused code is an error.
- **K2 (L)** A function is at most 60 lines, a component at most 200, a file at most 300. A longer unit is split by responsibility before it is merged. Pages that hold only static text are exempt.
- **K3 (L)** Formatting and import order are automatic and checked in CI.
- **K4 (R)** Names say what a thing is in the shop's own terms. One concept has one name everywhere.
- **K5 (R)** A comment explains why, never what, and never history, authorship or intent. Exported code is documented only when its use is not obvious from its name and type. No commented-out code.
- **K6 (R)** No dependency is added for something the platform or an existing dependency already does.

### 8. Testing

Tests prove the behaviour the shop promises. A test that cannot be tied to such a behaviour or a rule above is deleted or replaced.

| Level                 | Proves                                                                            | Uses                                                                           | Name                                        | Count in practice                                           |
| --------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------- | ----------------------------------------------------------- |
| **Unit**              | Pure logic: pricing, status rules, parsing, formatting, validation                | No database, no network                                                        | `*.test.ts`                                 | Many, fast                                                  |
| **Integration**       | Rules that live in the database: stock, idempotency, ownership, refunds, audit    | The real test database, real transactions; the payment provider's API stand-in | `*.integration.test.ts`                     | Enough to cover every invariant, including concurrent cases |
| **Component**         | One piece of UI behaves for the user: states, messages, accessibility             | Simulated browser; server actions replaced                                     | `*.test.tsx`                                | One file per interactive component                          |
| **End to end**        | A whole journey works across browser, server and database                         | A running app, test database, mail catcher                                     | `e2e/*.spec.ts`                             | At least one per must-have journey                          |
| **Provider contract** | Our requests are accepted and our understanding of the provider's events is right | The provider's real test mode                                                  | `e2e/provider/*.spec.ts`, run on a schedule | A few, for payments                                         |

- **T1 (R)** A test's name says the behaviour it proves, so what is covered can be read from the test names.
- **T2 (R)** Test behaviour a user or the business sees, not how the code is arranged. A test that only checks that a mock was called is rejected.
- **T3 (R)** Assert on outcomes: stored rows, returned results, what the user sees.
- **T4 (T)** Anything that touches stock, money or idempotency has a concurrent test.
- **T5 (R)** Test data comes from shared factories. A test resets what it uses and never depends on another test.
- **T6 (C)** Integration and end-to-end tests never run at the same time; they share the test database.
- **T7 (R)** A defect fix starts with a test that fails for it.

### 9. Change process in code

- **P1 (C)** Format, lint, types, unit, component and integration tests pass before merge; end-to-end, accessibility and performance checks run in CI.
- **P2 (R)** One purpose per pull request, in small steps, titled in the conventional commit style.
- **P3 (R)** A change that alters behaviour updates the document it affects in the same pull request.
- **P4 (R)** A decision that is hard to reverse or that sets a rule is recorded in [docs/decisions.md](docs/decisions.md) with its reason and consequence, in the same pull request.
- **P5 (R)** Hooks and checks are never skipped.

## Dependency updates

Dependabot opens one pull request a week for all minor and patch updates and a separate pull request for each major update. A minor and patch pull request is merged once CI is green. A major update is read for breaking changes and merged on its own; when the new major needs a newer runtime, the runtime pins move with it. A Dependabot branch that a newer pull request has replaced is closed and its branch deleted. Code scanning and secret scanning run on every pull request (`.github/workflows/security.yml`).

## Review

A pull request that changes authentication, payments, orders, the admin area, security headers, migrations, infrastructure or the pipeline asks the owners in `.github/CODEOWNERS` for review. While one person maintains the project, GitHub cannot ask for an approval from someone else, so the author merges after CI passes and rereads the diff of those paths once more. When a second maintainer joins, turn on "Require review from Code Owners" for `main`; that setting belongs to the repository owner. CI runs `pnpm check:owners`, which fails when CODEOWNERS leaves one of those paths without an owner or names a path that no longer exists.

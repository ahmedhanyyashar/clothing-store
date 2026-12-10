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

## Dependency updates

Dependabot opens one pull request a week for all minor and patch updates and a separate pull request for each major update. A minor and patch pull request is merged once CI is green. A major update is read for breaking changes and merged on its own; when the new major needs a newer runtime, the runtime pins move with it. A Dependabot branch that a newer pull request has replaced is closed and its branch deleted. Code scanning and secret scanning run on every pull request (`.github/workflows/security.yml`).

## Review

A pull request that changes authentication, payments, orders, the admin area, security headers, migrations, infrastructure or the pipeline asks the owners in `.github/CODEOWNERS` for review. While one person maintains the project, GitHub cannot ask for an approval from someone else, so the author merges after CI passes and rereads the diff of those paths once more. When a second maintainer joins, turn on "Require review from Code Owners" for `main`; that setting belongs to the repository owner. CI runs `pnpm check:owners`, which fails when CODEOWNERS leaves one of those paths without an owner or names a path that no longer exists.

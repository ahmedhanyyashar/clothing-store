# Security review

The authentication code, server actions, route handlers, migrations and every place input reaches the database, an email or a provider, read against NFR-SEC-01 to 07 and the chapters of the OWASP Application Security Verification Standard (ASVS 5.0). The review is a reading of the code and its tests, not a penetration test.

## Requirements to code

| Requirement | Where it holds                                                                                                                                                                                                                                                      | Status |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| NFR-SEC-01  | Every file with server actions calls `requireUser` or `requireRole` in each exported function, except `loadCartProducts`, which returns only what the shop pages already show. Every page under `/account`, `/admin`, checkout and orders calls one of them itself. | met    |
| NFR-SEC-02  | Actions and route handlers that take input parse it with a zod schema (addresses, cart, checkout, products, uploads). The webhook verifies a signature before reading the body. Search text goes through `escapeLike`; no raw SQL and no `dangerouslySetInnerHTML`. | met    |
| NFR-SEC-03  | `src/lib/csp.ts` builds the policy with a nonce per response (`src/proxy.ts`), `frame-ancestors 'none'`, and `next.config.ts` adds `X-Frame-Options`, `nosniff`, referrer, permissions and HSTS headers. `src/lib/csp.test.ts` checks the policy.                   | met    |
| NFR-SEC-04  | Auth emails are not awaited in callbacks, so the response time does not depend on whether an account exists; sign-up and reset answer the same either way.                                                                                                          | met    |
| NFR-SEC-05  | Address, order, conversation and session queries take the user's id and filter by it; someone else's record is "not found". The signed-in devices list resolves a session id among the user's own sessions only.                                                    | met    |
| NFR-SEC-06  | `src/env.ts` validates configuration at start-up; secrets come from Secrets Manager. The logger replaces every email address in a line with `[email]`, because mail-server and database errors can carry one.                                                       | met    |
| NFR-SEC-07  | Sign-in, sign-up, reset and password changes use Better Auth's database-backed limits; uploads, the cart lookup and the assistant use `takeRequest`; the payment webhook is authenticated by signature and idempotent.                                              | met    |

## ASVS chapters

| Chapter                                 | Status         | Basis                                                                                                                                                                                                            |
| --------------------------------------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V1 Encoding and sanitization            | met            | React escapes output; Prisma parameterises queries; `escapeLike` for `LIKE`.                                                                                                                                     |
| V2 Validation and business logic        | met            | Server-side zod schemas; prices, totals and stock are computed and guarded on the server (decisions 20, 28, 29).                                                                                                 |
| V3 Web frontend security                | met            | Nonce-based CSP, framing denied, third-party scripts only after consent.                                                                                                                                         |
| V4 API and web service                  | met            | Route handlers check the session or a signature; responses carry no secrets.                                                                                                                                     |
| V5 File handling                        | met            | Uploads go straight to the bucket by presigned POST; the key format, size and type are checked, `inspectUpload` re-checks the object, and location metadata is stripped. Bucket CORS rules are untested (T-005). |
| V6 Authentication                       | ticketed       | Verified email, password minimum length, per-account limits, reset links. No breached-password check or second factor, recorded as accepted boundaries (T-067).                                                  |
| V7 Session management                   | met            | Opaque database sessions; HttpOnly, SameSite and Secure cookies from Better Auth; a reset or a password change can end every other session; the devices card lists and revokes sessions.                         |
| V8 Authorization                        | met            | Roles are checked on the server in every action and page; a non-admin gets a 404 under `/admin`; no screen or route sets a role.                                                                                 |
| V9 Self-contained tokens                | not applicable | Sessions are opaque database rows, not signed tokens.                                                                                                                                                            |
| V10 OAuth and OIDC                      | ticketed       | Google sign-in uses Better Auth's OAuth client. The rule that an existing account is matched only on an email Google has verified has not been exercised against Google (T-004).                                 |
| V11 Cryptography                        | met            | Password hashing and token generation by Better Auth; `BETTER_AUTH_SECRET` is at least 32 characters; nothing is hand-rolled.                                                                                    |
| V12 Secure communication                | met            | TLS at CloudFront, HSTS, secure cookies.                                                                                                                                                                         |
| V13 Configuration                       | met            | All configuration through `env`, validated at start-up; one image for every environment; throwaway values only in committed files.                                                                               |
| V14 Data protection                     | met            | Personal data is exported and deleted on request (REQ-PRV); addresses are copied onto orders and never logged; emails kept for retry are removed once sent.                                                      |
| V15 Secure coding and architecture      | ticketed       | Dependency updates are weekly and `pnpm audit` reports nothing. CodeQL, a full-history secret scan and `pnpm audit` run in CI (`.github/workflows/security.yml`).                                                |
| V16 Security logging and error handling | met            | JSON logs with email addresses removed; every admin change is in the audit log; errors shown to users carry no internals.                                                                                        |
| V17 WebRTC                              | not applicable | No real-time media.                                                                                                                                                                                              |

## Findings

| Finding                                                                                         | Ticket | State                                      |
| ----------------------------------------------------------------------------------------------- | ------ | ------------------------------------------ |
| Error messages from the mail server or the database could put an email address into a log line. | —      | Fixed in `src/lib/logger.ts`, with a test. |
| Google account matching on a verified email has not run against Google.                         | T-004  | Open                                       |
| Bucket CORS rules and the upload origin are untested against the real bucket.                   | T-005  | Open                                       |
| No breached-password check, bot challenge on sign-up, or second factor for admins.              | T-067  | Recorded as accepted boundaries            |
| Code scanning and secret scanning were not in CI.                                               | T-051  | Done                                       |

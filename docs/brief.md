# Product brief: Clothing Store

## Purpose

An online clothing store: shoppers browse, order and pay; the shop's staff fulfil orders, manage the catalog and see how the business is doing.

## Users

| User         | Wants                                                                                                                                             |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Visitor**  | Browse, search and filter clothes; see price, sizes and stock; fill a cart; know what the shop stores about them                                  |
| **Shopper**  | Everything a visitor can, plus: place an order by card or cash on delivery, keep delivery addresses, follow and cancel orders, manage the account |
| **Admin**    | Fulfil, cancel and refund orders; manage products, photos and stock; see sales and low stock; trust a record of who changed what                  |
| **Operator** | Deploy, observe, recover and secure the system; grant and revoke admin rights outside the web                                                     |

## Problem and goals

Online shops fail in predictable ways: stock is oversold, a payment is taken twice or lost, an admin changes something and nobody knows who, a customer cannot tell what happened to an order. The goals below address those.

1. **Correct commerce.** Stock is never oversold; an order is placed once; a card payment is believed only when the payment provider confirms it; a refund is never lost.
2. **Accountable administration.** Every admin change is recorded and attributable; orders move only through allowed states.
3. **Safe by default.** Access is checked on the server, input is validated at the boundary, sensitive actions are limited and logged, privacy choices are respected.
4. **Usable by everyone.** Accessible (WCAG 2.2 AA), responsive, fast on an ordinary connection.
5. **Operable.** Deployed from code, observable, recoverable, with written runbooks.

## Scope

**Version 1**

- Catalog: browse, filter, search, sort; product pages with photos, sizes and stock
- Cart kept in the browser
- Accounts: sign up with email verification, sign in, password reset, Google sign-in, profile, change password, delete account
- Sample accounts: one-click sign-in as a sample shopper or sample admin, and a command that loads sample shop data
- Saved delivery addresses
- Checkout by cash on delivery or by card, with a flat shipping fee that is waived on larger orders and prices that include tax; order history; cancellation while allowed; email notices
- Admin: orders and refunds, products, photo uploads, dashboard, audit log
- Privacy and legal pages, cookie consent, security headers
- Delivery and operations: containers, infrastructure as code, continuous delivery, logging, health checks

**Version 2**

- AI shopping assistant. Optional: the shop is complete and fully working without it, and it is off unless a provider is configured.

## Non-goals (version 1)

- Tax calculation by region, formal invoices, returns and exchanges (the order confirmation email is the customer's receipt)
- More than one currency or language (the design must not make them hard to add)
- Marketing features: discount codes, newsletters, reviews, wishlists, recommendations
- A native mobile application
- Marketplace features: several sellers, outside inventory sync

## Constraints

- Web application on TypeScript, Next.js, PostgreSQL, Stripe, S3 and AWS
- Cloud infrastructure is created only when needed, to control cost
- Every part is documented and tested

## Risks

| Risk                                                                     | Effect                                  | Handling                                                           |
| ------------------------------------------------------------------------ | --------------------------------------- | ------------------------------------------------------------------ |
| Card flow depends on live provider behaviour that tests cannot reproduce | A payment may fail in an unforeseen way | Verify in the provider's test mode before release                  |
| Payment events can be lost or delayed                                    | Orders stuck pending, stock held        | Specify reconciliation with the provider as a requirement          |
| Admin or system error corrupts stock or orders                           | Wrong inventory, unhappy customers      | Transactional changes, audit log, backups with a practised restore |
| Scope grows before the core is solid                                     | Core stays unfinished                   | Assistant is version 2; the non-goals above stand                  |
| Knowledge held by few people                                             | Hard to hand over or recover            | Written requirements, decisions and runbooks                       |

## Success measures

- Every must-have requirement has a passing test traced to it
- Every core journey passes end to end, including a card payment against the provider's test mode
- No known correctness or security defect in goals 1 to 3
- Automated accessibility checks pass on every page; performance budgets are met
- A restore from backup and a rollback have each been carried out once

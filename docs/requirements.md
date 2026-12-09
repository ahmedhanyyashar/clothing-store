# Requirements

Each requirement has an ID, a priority and acceptance criteria that a test can check.

- **Priority:** M = must for version 1, S = should for version 1.
- **IDs:** `REQ-<AREA>-<nn>` for behaviour, `NFR-<TOPIC>-<nn>` for qualities that apply everywhere.
- **Criteria** are written Given / When / Then. A requirement is met when every criterion holds.
- **Actors:** visitor (not signed in), shopper (signed in), admin, operator.

## Catalog (CAT)

**REQ-CAT-01 (M) Browse.** A visitor can see the shop's products, a page at a time, newest first by default.

- Given products exist, when a visitor opens the shop, then up to 12 products appear with name, photo and price, and page links when there are more.

**REQ-CAT-02 (M) Filter.** A visitor can narrow the list by one or more categories and one or more product types.

- Given a category and a type are chosen, then only products in those appear.
- Given several categories are chosen, then products in any of them appear.
- Given no product matches, then the page says so and offers a way back.

**REQ-CAT-03 (M) Search.** A visitor can search products by name.

- Given a search text, then only products whose name contains it appear, whatever its letter case.
- Given text with characters that have a special meaning in search, then it is matched as plain text.

**REQ-CAT-04 (M) Sort.** A visitor can sort by newest, lowest price or highest price.

**REQ-CAT-05 (M) Shareable views.** The filters, search, sort and page are in the address.

- Given a shop address with those values, when it is opened, then the same view appears.
- Given a filter changes, then the page number returns to 1.

**REQ-CAT-06 (M) Product page.** A visitor can open a product to see its photos, description, price, colors, and each size with whether it is available.

- Given a product has no photo, then a placeholder shows.
- Given a size has no stock, then it is shown as sold out and cannot be chosen.
- Given a product does not exist, then a not-found page is shown.

**REQ-CAT-07 (M) Home.** The home page shows best-selling and newest products.

**REQ-CAT-08 (M) Current data.** Price and availability shown are current at the time of viewing, never older than the last change made by an admin or a purchase.

**REQ-CAT-09 (S) Discoverability.** Every product page is listed in a sitemap and has a title and description suitable for search engines.

## Cart (CART)

**REQ-CART-01 (M) Add.** A visitor can add a product in a chosen size and quantity.

- Given no size is chosen, then nothing is added and the visitor is told to choose one.
- Given a quantity above the stock of that size, then it cannot be chosen, and a request beyond the stock adds only what is left and says so.

**REQ-CART-02 (M) Review and change.** A visitor can see the cart's lines with name, photo, size, unit price, quantity and line total, change a quantity, remove a line, and see the subtotal.

**REQ-CART-03 (M) Always current.** Names, photos, prices and stock shown in the cart are current, not those from when the item was added.

- Given a price changed since the item was added, then the cart shows the new price.
- Given a size is sold out or the product no longer exists, then the line is flagged and not counted in the subtotal.
- Given the quantity wanted exceeds the stock, then the line shows the lower quantity that will be bought.

**REQ-CART-04 (M) Persistence.** The cart survives reloads and later visits in the same browser, and is not shared with other browsers or people.

**REQ-CART-05 (M) Sign-in.** A visitor who signs in keeps the cart. Signing out, or a different person signing in on the same browser, starts with an empty cart.

**REQ-CART-06 (M) Limits.** A line holds at most 10 of one product and size and a cart at most 50 lines. Invalid stored data is discarded, never shown.

**REQ-CART-07 (M) Access.** The cart is available from every page through a header button showing the item count, as a drawer, and on its own page.

## Accounts (ACC)

**REQ-ACC-01 (M) Sign up.** A visitor can create an account with name, email and password.

- Given a password shorter than 12 characters, then it is refused with the reason.
- Given an email already in use, then the response is the same as for a new one, and the visitor cannot tell whether an account exists.

**REQ-ACC-02 (M) Email verification.** An account cannot sign in until its email address is verified by the emailed link.

- Given an unverified account tries to sign in, then it is refused and a new verification email is sent.

**REQ-ACC-03 (M) Sign in and out.** A shopper can sign in with email and password, and sign out. After signing in they return to the page they were heading to, never to an address outside the shop.

**REQ-ACC-04 (M) Google sign-in.** A visitor can sign up or sign in with a Google account.

- Given a Google account whose email matches an existing account, then it signs into that account only if the email is verified by Google.

**REQ-ACC-05 (M) Password reset.** A shopper who forgot their password can request a reset link by email.

- Given any email, then the response is identical whether or not an account exists.
- Given a reset link is used, then the password changes, the link cannot be used again, and all the shopper's sessions end.

**REQ-ACC-06 (M) Change password.** A shopper with a password can change it by giving the current one.

- Given the change succeeds, then they can end their other sessions, and a notice with a way to recover the account is emailed.
- Given a shopper who only uses Google, then the screen explains there is no password.

**REQ-ACC-07 (M) Profile.** A shopper can see their email and change their name. The email address cannot be changed.

**REQ-ACC-08 (M) Delete account.** A shopper can delete their account after confirming with their password (or a fresh sign-in for Google-only accounts).

- Given an order that is pending, confirmed or shipped, then deletion is refused and says why.
- Given deletion succeeds, then the account, sessions and linked accounts are removed, and past orders remain with the name, phone and address anonymised.

**REQ-ACC-09 (M) Protected pages.** Account, checkout and order pages require sign-in; a visitor is sent to sign in and then back.

**REQ-ACC-10 (M) Abuse limits.** Sign-in, sign-up, password reset and account changes are rate limited per account or address, and a refusal says to try later.

**REQ-ACC-11 (S) Sample accounts.** The sign-in page offers one-click sign-in as a sample shopper and as a sample admin, so the shop and its admin area can be explored without registering.

- Given either button, then the visitor is signed in through the normal sign-in and has the ordinary rights of that role, no more and no less.
- Given an address that cannot receive mail (the sample accounts), then no email is sent to it.

**REQ-ACC-12 (S) Devices.** A shopper can see the devices they are signed in on and sign any of them out, or all but the current one.

- Given a session that belongs to someone else, then it is not found and stays signed in.
- Given the list, then no session token reaches the browser.

## Saved addresses (ADR)

**REQ-ADR-01 (M) Manage.** A shopper can add, edit and delete delivery addresses, each with label, recipient, phone, street, city, region, postal code, country and delivery notes.

**REQ-ADR-02 (M) Limit.** A shopper can keep at most 3 addresses; adding another says why it is refused.

**REQ-ADR-03 (M) Default.** One address is the default. The first saved is the default automatically; the shopper can choose another; deleting the default makes the newest remaining the default.

**REQ-ADR-04 (M) Country rules.** The form follows the country: a list of regions where the country has one, a postal code checked against the country's format with an example, a phone number checked for the country and stored in international form.

- Given invalid values, then each problem is shown beside its field.

**REQ-ADR-05 (M) Ownership.** A shopper can see and change only their own addresses. Another person's address is reported as not found.

**REQ-ADR-06 (M) Return path.** Adding an address from checkout returns the shopper to checkout.

**REQ-ADR-07 (M) Concurrency.** Simultaneous requests cannot exceed the limit or leave two defaults.

## Orders (ORD)

**REQ-ORD-01 (M) Checkout access.** Only a signed-in shopper can check out. A visitor is sent to sign in, and the cart waits for them.

**REQ-ORD-02 (M) Review.** Checkout shows the lines, the delivery address choice, the payment choice (card or cash on delivery), shipping and the total, with links to the terms and the privacy policy.

- Given the shopper has no saved address, then they are offered to add one and return.

**REQ-ORD-03 (M) Totals.** Shipping is a flat fee, waived when the subtotal reaches the free-shipping amount. Prices include tax and no tax line is shown. The shown total equals the amount charged.

**REQ-ORD-04 (M) Authoritative data.** The server decides prices and availability; the browser supplies only product, size, quantity, address and payment method.

- Given a line cannot be bought as asked, then no order is created, nothing changes, and each such line is reported by name with how many are left.

**REQ-ORD-05 (M) No overselling.** Stock never goes below zero, and a unit is never sold to two orders.

- Given two shoppers buy the last unit at the same moment, then exactly one order succeeds.
- Given any line of an order fails, then no stock is taken for any line.

**REQ-ORD-06 (M) Once only.** Submitting the same checkout twice (double click, retry) creates one order and takes stock once.

**REQ-ORD-07 (M) Order record.** An order keeps the name, size, image and unit price of each item, and the delivery address, as they were when placed. Later changes to a product or a saved address do not change it. The order number is random, readable and says nothing about order volume.

**REQ-ORD-08 (M) Own orders.** A shopper can list their orders, newest first, and open one to see items, totals, address, payment and status. Only the owner can see an order; others get not found.

**REQ-ORD-09 (M) Status.** An order is pending, confirmed, shipped, delivered or cancelled and moves only forward through allowed steps; delivered and cancelled are final.

**REQ-ORD-10 (M) Cancellation.** A shopper can cancel an order while it is pending; its stock returns exactly once. After confirmation only an admin can cancel.

**REQ-ORD-11 (M) Notices.** The shopper is emailed when a cash order is placed, when a card order is paid, and when an order is shipped, delivered or cancelled. A mail failure never undoes the change.

**REQ-ORD-12 (S) Cash on delivery.** A cash order is confirmed by an admin, and delivering it records the cash as received.

## Payments (PAY)

**REQ-PAY-01 (M) Card payment.** A shopper who chooses card is taken to the payment provider's hosted page to pay. Card details never reach the shop's servers.

- Given the order is created, then its stock is held while the payment page is open.
- Given the payment page cannot be opened, then the order is cancelled, its stock released, and the shopper told nothing was charged.

**REQ-PAY-02 (M) Confirmation by the provider.** An order is marked paid only on a message from the payment provider that is verified as genuine. A redirect, an address or any browser input never marks an order paid.

- Given a message with an invalid or missing signature, then it is rejected and changes nothing.
- Given the shopper returns before the message arrives, then the order page says the payment is being confirmed and updates by itself when it arrives.

**REQ-PAY-03 (M) Paid means confirmed.** When payment is confirmed the order becomes confirmed, records the payment, and the shopper is emailed.

**REQ-PAY-04 (M) Idempotent.** Each provider message is applied once however many times it is delivered, including copies delivered at the same moment.

**REQ-PAY-05 (M) Amount check.** A payment whose amount or currency differs from the order is not accepted, and is reported as an error for an operator.

**REQ-PAY-06 (M) Unpaid expiry.** A card order not paid within about half an hour is cancelled and its stock returns, and its payment page can no longer be used.

**REQ-PAY-07 (M) Pay later.** A shopper can open the payment page again from a pending card order for as long as it is payable. Asking repeatedly never creates a second payment page.

**REQ-PAY-08 (M) Late payment.** A payment that arrives for an order already cancelled is refunded automatically, and the order stays cancelled.

**REQ-PAY-09 (M) Reconciliation.** An order whose provider messages never arrive does not stay pending indefinitely. The shop asks the provider for the payment's true state and applies it by the same rules as a message.

- Given a card order is paid at the provider but the message was lost, then it becomes confirmed without manual work.
- Given a card order is unpaid and its page has expired at the provider, then it is cancelled.

**REQ-PAY-10 (M) Order's own data.** Amounts, names and images sent to the provider come from the order, not from the product's current values.

**REQ-PAY-11 (M) Refund.** A paid order that is cancelled is refunded in full exactly once however often it is attempted. If the provider refuses or is unavailable, the order is cancelled with a refund recorded as owed, and an admin can retry.

## Admin orders (AOR)

**REQ-AOR-01 (M) List.** An admin can list all orders, newest first, 20 a page, filter by status, search by order number, recipient name or customer email, and sort by listed columns.

**REQ-AOR-02 (M) Detail.** An admin can open an order to see the customer, delivery address, items, payment, and the history of changes to it.

**REQ-AOR-03 (M) Allowed steps only.** The order page offers only the steps allowed now: confirm, ship, deliver, cancel, retry refund. Any other step is refused even if requested directly.

- Given a card order, then it is confirmed by its payment and never by hand.
- Given two admins act on the same order at once, then one step is applied and the other is told it is no longer possible.

**REQ-AOR-04 (M) Customer notice.** Shipping, delivering and cancelling email the customer after the change is saved.

**REQ-AOR-05 (M) Cancel with refund.** Cancelling a paid card order returns its stock and refunds the payment. If the refund fails, the order shows "cancelled, refund owed" and offers a retry.

**REQ-AOR-06 (M) Cash received.** Delivering a cash order records the cash as received.

**REQ-AOR-07 (M) Audited.** Each step is recorded in the audit log in the same change (see REQ-ADM-03).

## Admin catalog (APR)

**REQ-APR-01 (M) List.** An admin can list products, newest first, search by name, and sort by listed columns.

**REQ-APR-02 (M) Create and edit.** An admin can add and edit a product with name, description, price, category, type, best-seller flag, sizes with stock each, colors, and photos.

- Given a price typed as 24.99, then it is stored exactly as 2499 cents. Prices are never held as fractions.
- Given invalid values, then each problem is shown beside its field.

**REQ-APR-03 (M) Stock edits are safe.** A save changes a size's stock only if the admin changed that number and no one else changed it since the form loaded. Otherwise nothing is saved and the admin is told to reload.

- Given a customer buys a size while an admin has the form open, then saving the old form does not overwrite the sale.

**REQ-APR-04 (M) Sizes.** A size is identified by its label; the form does not rename one.

**REQ-APR-05 (M) Delete.** An admin can delete a product after confirming. Orders already placed keep their own copy of what was bought.

**REQ-APR-06 (M) Photos.** An admin can add up to four photos per product, put them in order (the first is the main photo) and remove them.

- Given a file over 5 MB, empty, or not JPEG, PNG or WebP, then it is refused and never stored.
- Given a file whose content is not the image type it claims, then saving is refused.
- Given a photo is removed or a product deleted, then its files are deleted, except a file a placed order still shows.
- Given a photo with metadata such as the place it was taken, then the stored file carries none of it and is at most 2000 pixels on a side.

**REQ-APR-07 (M) Direct upload.** Photo data goes from the admin's browser to storage without passing through the application servers. Only admins can start an upload.

**REQ-APR-08 (M) Unused files.** Files that nothing refers to are removed by an operator-run clean-up, which can first list what it would remove. A file that the clean-up can remove can no longer be attached to a product.

**REQ-APR-09 (M) Audited.** Every create, edit and delete is recorded in the audit log, including price and stock changes (see REQ-ADM-03).

## Admin access, dashboard and audit (ADM)

**REQ-ADM-01 (M) Access.** Admin pages and actions are available only to admins, checked on the server for each request. Anyone else, signed in or not, gets the same not-found response.

**REQ-ADM-02 (M) Granting admin.** Admin rights are granted and revoked only by an operator command, for an existing account with a verified email. Nothing in the web application can create an admin or change a role. The last admin cannot be revoked without an explicit override.

**REQ-ADM-03 (M) Audit log.** Every change made by an admin or operator is written to an audit log in the same transaction as the change, in words a person can read unaided, naming who did it. The name stays even if the account is later deleted. An admin can list the log, newest first.

**REQ-ADM-04 (M) Dashboard.** An admin can see revenue for the last 30 days and all time, orders waiting, customers, products, best sellers, and sizes running low.

- Given a payment, then it counts on the day it was paid (UTC); refunded orders do not count.
- Given a figure cannot be loaded, then an error is shown, never zero.
- Given the revenue chart, then the same numbers are available as a table.

**REQ-ADM-05 (M) Lists.** Admin lists are paged, sortable by listed columns only, with the sort kept in the address, and never pass visitor text to the database as a sort.

## Privacy and legal (PRV)

**REQ-PRV-01 (M) Consent.** On a first visit a banner offers two equally prominent choices for optional analytics. No analytics script loads and no analytics cookie is set before the visitor allows it.

- Given a choice is made, then it is remembered for a year and can be changed later from the footer.
- Given analytics is not configured, then no consent for it is asked or used.

**REQ-PRV-02 (M) Legal pages.** The privacy policy, terms of sale and cookie policy are reachable from every page's footer, and the terms and privacy policy from checkout. They describe what the shop actually stores, who receives it and for how long.

**REQ-PRV-03 (M) About and contact.** About and contact pages exist and are linked from the footer.

**REQ-PRV-04 (M) Data deletion.** Deleting an account removes personal data as described in REQ-ACC-08 and the privacy policy.

**REQ-PRV-05 (S) Data export.** A shopper can obtain a copy of the personal data held about them.

## Shopping assistant (AST)

**REQ-AST-01 (S) Retention.** A saved conversation that nobody has added to for 90 days is deleted, and a shopper can delete any of their own at any time.

**REQ-AST-02 (S) Provider outage.** When the model provider cannot be reached, the assistant says it is not available and answers with a service-unavailable status; no other page or action of the shop is affected.

**REQ-AST-03 (S) Spend cap.** The assistant answers at most 2000 requests a day across all visitors and shoppers; after that it says it is resting until tomorrow. Each reply is also bounded in length and in model calls.

**REQ-AST-04 (S) Limits per visitor.** A visitor is limited by network address and a signed-in shopper by account, each in a five-minute window, and a refusal says to wait a moment.

## Qualities (NFR)

### Security

**NFR-SEC-01 (M)** Every page, route and action that needs a signed-in user or an admin checks that itself on the server; a front-end check or a redirect is never the only protection.

**NFR-SEC-02 (M)** All input is validated at the boundary on the server, whatever the front end already checked.

**NFR-SEC-03 (M)** Every response carries a content security policy with a fresh nonce; scripts run only with it; the site cannot be framed.

**NFR-SEC-04 (M)** Responses never reveal whether an email address has an account.

**NFR-SEC-05 (M)** Every query for a shopper's data is filtered by that shopper; another person's data is reported as not found.

**NFR-SEC-06 (M)** Secrets and personal data such as addresses are never in the code or in logs; configuration is validated at start-up and a missing value stops the start.

**NFR-SEC-07 (S)** Sensitive endpoints (sign-in, password reset, payment webhook, uploads) are rate limited or authenticated by signature.

### Accessibility

**NFR-A11Y-01 (M)** Every page meets WCAG 2.2 level AA, checked automatically on every page and by keyboard and screen reader on the main journeys.

**NFR-A11Y-02 (M)** Every interactive element has an accessible name; errors are announced; colour is never the only signal; light and dark themes both meet contrast.

### Performance

**NFR-PERF-01 (M)** Pages meet agreed Lighthouse budgets in CI (performance, accessibility, best practices, SEO).

**NFR-PERF-02 (S)** A product list or order list renders in under one second at the expected data size.

### Reliability and data

**NFR-REL-01 (M)** Money is held as whole cents and displayed only through one formatter.

**NFR-REL-02 (M)** Multi-step changes (placing an order, cancelling, saving a product) are all-or-nothing.

**NFR-REL-03 (M)** Mail and payment-provider outages never lose an order or a refund; failed work is recorded and can be retried.

**NFR-REL-04 (M)** Database changes ship as versioned migrations that run before the new version takes traffic, with automatic rollback if the new version is unhealthy.

### Operations

**NFR-OPS-01 (M)** Logs are structured, one record per line, with errors identifiable by route and request.

**NFR-OPS-02 (M)** Health and readiness endpoints exist; readiness fails when the database cannot be reached.

**NFR-OPS-03 (M)** The system is created, changed and removed from code. Each environment accepts traffic only through the layer in front of it, and the database is not reachable from the internet.

**NFR-OPS-04 (M)** Backups exist and a restore has been performed.

**NFR-OPS-05 (M)** Dependencies are kept current on a schedule, with audits for known vulnerabilities.

**NFR-OPS-06 (S)** One operator command loads the sample catalog and sample shop data (customers, orders in every status, an admin log) and can be repeated to restore it; it replaces earlier sample data and leaves other accounts alone.

### Compatibility

**NFR-COMP-01 (M)** Works on the current and previous major versions of Chrome, Edge, Firefox and Safari (desktop, and Chrome on Android and Safari on iOS), on phone, tablet and desktop widths. Core pages work without client-side scripts where practical (browsing, filters, sorting). The automated runs cover desktop Chromium everywhere, and the shopper journeys on a phone viewport and in Firefox in CI; Safari is checked by hand before a release.

**NFR-COMP-02 (S)** Code is written so a second currency or language can be added without rewriting logic: money through one formatter, text out of logic.

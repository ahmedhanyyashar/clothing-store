# Features

What each part of the shop does and why, in the order a customer meets it. The reasoning behind the larger choices is in [decisions.md](decisions.md).

## Shop

- **Home** features the best sellers and the latest arrivals.
- **Shop** (`/shop`) filters by category and type (several of each at once), searches by name, sorts by newest or price, and shows 12 products a page. Everything is in the URL, for example `/shop?category=men,women&type=jeans&page=2`, so any view can be shared.
- **Product pages** (`/products/<id>`) show the photos, price, sizes with their availability, and colors.
- These pages render per request, so stock is always current and the build needs no database.

## Cart

- A product page has a size picker, a quantity and an add button. Sold-out sizes cannot be chosen, and the quantity never goes past the stock of the chosen size.
- The header's cart button shows the item count and opens the cart in a drawer. `/cart` is the full page, with quantity changes, removal and the subtotal.
- The cart lives in the browser (`localStorage`) and holds only product ids, sizes and quantities. Names, images, prices and stock are read from the server whenever the cart is shown, so a price change shows up at once. A line whose size sold out, or whose product was removed, is flagged and left out of the total.
- A visitor who signs in keeps the cart they filled. Signing out, or a different person signing in, empties it.

## Authentication

- **Sign-up** needs a verified email address: the account cannot sign in until the emailed link is used. Google sign-in is also available when it is configured. Without `SMTP_URL` no mail is sent, so sign-up needs no confirmed address and signs the new account in at once; without the Google values the sign-in and sign-up pages show no Google button.
- **Passwords** must be at least 12 characters. A reset link signs the user out everywhere.
- **Responses never reveal** whether an email address has an account.
- **Access control** is checked on the server with `requireUser` and `requireRole` from `src/features/auth/session.ts`. The proxy only redirects early.
- **Roles** are `USER` and `ADMIN`. A role cannot be set from a request.

## Account

- `/account` shows the signed-in user's email and changes their name.
- `/account/settings` changes the password: it needs the current one, can sign out the other devices, and emails the owner a notice with a reset link in case it was not them. Someone who only uses Google has no password, so that card says so. A devices card lists the browsers signed in to the account, each with a sign-out button, and signs out all but the current one.
- `/account/addresses` keeps up to 3 saved delivery addresses, one of them the default (the first is, automatically). Each has a label, recipient, phone, street, city, region, postal code, country and delivery notes. The form follows the country: a list of states or provinces where there is one, a postal code checked against that country's format (with an example), and a phone number checked for that country and stored in international form.
- Deleting the account needs the password again (or a recently created session for Google-only users) and removes the user, their sessions and linked accounts.
- The email address is the account's identity and cannot be changed (see decision 26).
- Both the password change and the deletion are rate limited to 5 attempts a minute.

## Checkout and orders

- **Checkout** (`/checkout`) is for signed-in users: a visitor is sent to sign in and the cart waits for them. They review the items, choose a saved address (or add one and come straight back), and place the order. They pay by card on Stripe's page, or in cash on delivery.
- **Totals:** shipping is a flat $5.00, free from $75.00, and prices include tax, so there is no tax line. Both numbers live in `src/features/cart/pricing.ts`.
- **Placing an order** reads prices and stock from the database again; the cart in the browser is only a request. Stock is taken with a guarded update inside one transaction, so two buyers can never both get the last item, and an order that cannot be filled changes nothing. A line that cannot be bought is reported by name, with how many are left.
- **An order is a copy.** It keeps the name, size, image and price of each item and the delivery address as they were, so editing a product or an address later never changes it. Order numbers are random and readable (for example `CS-7K2M9QXD`).
- **Double clicks and retries** are harmless: each checkout screen has one key, and the same key returns the same order.
- After placing an order the shopper lands on its page, `/account/orders/<number>`, which only its owner can open.
- `/account/orders` lists the user's orders. A pending order can be cancelled, which puts its stock back. Moving an order to confirmed, shipped or delivered takes a person with admin rights, which is also why cancelling is limited to pending orders. A confirmation email is sent when the order is placed.
- An account with an order that is still pending, confirmed or shipped cannot be deleted. Otherwise the orders stay, with the customer's name, phone and address replaced (see decision 31).

## Payments

- **Pay by card** sends the shopper to Stripe's own page, so card details never reach this app. The order is made first and holds its stock; the payment page closes after about half an hour, and an unpaid order is then cancelled and its items go back on sale. "Pay now" on the order page reopens the same payment page while it is open.
- Coming back from Stripe, the order page says "Confirming your payment" until Stripe's signed message arrives, then shows the order as paid and confirmed. Nothing in the address can make an order look paid.
- **The webhook** (`POST /api/webhooks/stripe`) is the only thing that marks an order paid. It checks Stripe's signature first, applies each event once however often Stripe sends it, and refuses a payment whose amount does not match the order. A payment that arrives after the order was cancelled is refunded automatically.
- **Trying it by hand:** put a Stripe test secret key in `.env`, run `stripe listen --forward-to localhost:3000/api/webhooks/stripe` (the Stripe CLI) and copy the `whsec_` secret it prints into `STRIPE_WEBHOOK_SECRET`. Pay with the test card 4242 4242 4242 4242, any future date and any CVC.
- **Tests** never reach Stripe: `pnpm compose` starts `stripe-mock`, a server generated from Stripe's own API description, and the webhook is tested with events signed by the test secret.

## Photos

- **Storage** is an S3 bucket. The browser sends each photo straight to it with a one-time signed form (`POST /api/uploads/presign`), so image data never passes through the app. Only an admin can ask for a form; anyone else gets a 404.
- **S3 itself refuses** a file that is empty, over 5 MB, or not of the type the form was made for (JPEG, PNG or WebP), so a bad file is never stored. File names are chosen by the server (`products/<random id>.<ext>`), never by the browser.
- **The first bytes are read again** when a product is saved (`inspectUpload`): what a browser claims about a file is not trusted, so a script renamed `.png` is refused and nothing is saved.
- **On a product**, up to four photos are added, put in order (the first is the main one) and removed in the product form. A product with none shows a placeholder. Removing a photo or deleting a product deletes its files, except a file that a placed order still shows as its thumbnail. The sample catalog's pictures are files of the app and are never deleted.
- **Unused files** are cleaned up by `pnpm storage:sweep`, which an operator runs or schedules: it deletes files older than a day that no product and no placed order refers to (uploads that were never saved, files whose deletion failed). `--dry-run` only lists them. A photo can be attached for 12 hours after it is uploaded, half the time the sweep waits, so a file the sweep can take can no longer be saved onto a product.
- **Locally**, `pnpm compose` starts `storage`, an S3-compatible stand-in, and `pnpm storage:setup` creates the bucket in it. The same stand-in runs in CI. Set `S3_ENDPOINT_URL` to nothing to use AWS.

## Admin

- **Becoming an admin** is the operator's job, not the app's: `pnpm admin:grant <email>` promotes an existing account whose address is verified, and `pnpm admin:revoke <email>` takes the role away (it refuses to remove the last admin unless given `--force`). Nothing in the web app can create an admin, and a role cannot be set from a request. In production, run it with `DATABASE_URL` pointing at the production database.
- **`/admin`** is for admins only. Every admin page checks the role on the server; anyone else, signed in or not, gets the same "page not found", so the area's existence is not revealed. The "Admin" link in the header is shown to admins only and is display, not protection.
- **The dashboard** shows revenue for the last 30 days and all time, orders waiting, customers, products, best sellers and sizes running low. Revenue counts a payment on the day it was paid (UTC), and orders that were refunded do not count. The chart is plain markup with a table of the same numbers for screen readers.
- **Sorting.** The order and product lists share one table (`DataTable`): a heading with a ▲▼ mark sorts by that column, and choosing it again reverses the order. The sort is in the address (`?sort=price&dir=asc`), so it survives a reload, can be shared, works without JavaScript, and is kept by the search, the filters and the paging. Only the listed columns can be sorted; any other value is ignored.
- **Orders** (`/admin/orders`) lists every order, newest first, with a filter by status and a search by order number, recipient name or customer email, 20 to a page. An order's page shows the customer, delivery address, items, payment and the history of changes to it, and offers only what can be done to it right now: confirm, ship, deliver or cancel. A card order is confirmed by its payment, never by hand. Delivering a cash order records the cash as paid. Shipping, delivering and cancelling email the customer.
- **Cancelling a paid card order** puts the stock back and refunds the payment. If Stripe refuses or is down, the order stays "cancelled, refund owed" and the page offers **Retry refund**; the refund is made once however often it is tried (see decision 37).
- **Products** (`/admin/products`) lists the catalog, newest first, searchable by name. An admin adds a product, edits it and deletes it. A form takes the name, description, price (typed as 24.99 and stored as whole cents), category, type, whether it is a best seller, its sizes with the stock of each, its photos, and its colors. Deleting is for good and asks first; orders already placed keep their own copy of what was bought.
- **Stock edited by hand is checked against what the admin saw.** A save changes a size's stock only if the admin changed that number, and only if nobody has changed it since (a customer buying, another admin). Otherwise nothing is saved and the admin is told to reload, so an old form can never overwrite a sale (see decision 38). Every change, including a price or stock change, is written to the audit log in words.
- **The audit log** (`/admin/audit`) lists every change made by an admin or an operator, newest first. An entry is written in the same transaction as the change it describes, and it keeps the name of whoever did it even if their account is later deleted (see decisions 35 and 36).

## Demo data

`pnpm db:seed` loads the sample catalog and a demo shop on top of it: twelve customers, a demo admin, and 72 orders over the last 60 days in every state (delivered, shipped, confirmed, pending, cancelled, refunded), with the admin log that goes with them and a few sizes running low or sold out. It uses fixed numbers, so it looks the same every time, and running it again replaces the previous demo data without touching other accounts. The demo accounts are `demo@clothing-store.example` and `demo-admin@clothing-store.example`, and the password is `demo-password`.

The sign-in page offers **Use the demo shopper** and **Use the demo admin**, so a visitor can look around without an account. They are ordinary seeded accounts, so the demo admin can do everything an admin can. No email is sent to demo addresses, in any environment, so the demo users never receive order or status emails. The demo admin is a real admin on shared data: anyone who signs in with it can change products and orders, so it is for exploring a demonstration, and a shop with real customers does not offer it. Anyone's changes are undone by loading the demo data again (`pnpm db:seed`, or the _Seed the demo data_ workflow for the AWS stack), and a stack set up as a demonstration does that every night (`restoreSampleData`).

## Shopping assistant

- **Off unless configured.** With `AI_PROVIDER` set (`google` with an API key, or `mock` for tests and demos), a chat button opens a panel that answers questions about the catalog. Without it there is no button and `/api/chat` answers 404.
- **What it can do:** search the catalog, show product details, best sellers and new arrivals, and add, change and remove cart lines. A signed-in shopper can also ask about their own orders (status, items, totals). Results appear as cards with links.
- **The cart stays in the browser.** The model's cart tools run there, with the stock read fresh from the server, and a successful add shows a toast.
- **Conversations:** a signed-in shopper's last 20 are saved, can be reopened from History and deleted, and go when the account is deleted. A visitor's chat is not saved, and closing the panel keeps it until the page is reloaded.
- **Limits:** a signed-in shopper is limited per account and a visitor per address, in the shared `rate_limit` table; messages, history, reply length and tool steps are capped. The privacy policy names the provider and what it receives.

## Feedback

- **Toasts** confirm an action that succeeded (added to the cart, saved, cancelled, signed out). They are announced to screen readers and have a close button. Errors stay next to the field or button they belong to, so they can be read and fixed.

## Privacy and security headers

- **About and contact:** `/about` and `/contact` say plainly that the shop is a demonstration project; the about page names who runs it and the licence, and the contact page gives a placeholder email and a link to the shopper's orders. Both are linked from the footer and listed in the sitemap.
- **Legal pages:** the privacy policy, terms of sale and cookie policy (`/privacy`, `/terms`, `/cookies`) are linked from the footer, and the terms and privacy policy from checkout. They describe what the shop actually stores, who receives it and how long it is kept.
- **Consent:** a first visit shows a banner with two equal choices. Nothing is loaded from Google, and no analytics cookie is set, until "Allow analytics". The choice is kept in a cookie of our own for a year and can be changed from "Cookie settings" in the footer. Set `NEXT_PUBLIC_GA_ID` to turn analytics on at all.
- **Content Security Policy:** every page gets its own policy with a fresh nonce (`src/proxy.ts`, `src/lib/csp.ts`): scripts run only with that nonce, nothing can frame the site, and connections go only to the site, the photo bucket and (when configured) Google Analytics. Because the nonce is per response, pages render per request.

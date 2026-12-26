# Known limitations

What the shop does not do, or does only in part. A **boundary** is a deliberate choice; a **gap** is work not done yet.

## Shop and orders

- **One currency (USD) and one language (English)** (boundary). Money goes through one formatter and text is kept out of logic. Reopened by a second market.
- **No regional tax, invoices, receipts or returns** (boundary). The order confirmation email is the receipt.
- **The cart is per browser** (boundary). Signing in on another device starts with an empty cart.
- **The product list cannot be sorted by stock** (boundary). Stock is a sum over sizes, not a column.
- **Photos have no alternative text of their own** (boundary). The main photo is described by the product's name and thumbnails are decorative.
- **The assistant keeps at most 20 conversations per shopper and has one provider** (boundary).

## Accounts and security

- **The email address of an account cannot change** (boundary, [decision 26](decisions.md)).
- **No breached-password check on sign-up** (boundary). It would send a hash prefix of every new password to a third party. The minimum length, the verified email and the per-address limits stand in for it.
- **No bot challenge on sign-up** (boundary). A challenge is a third-party script that needs consent. Sign-up is limited per address, and an account that never verifies its email is deleted after seven days.
- **No second factor for admins** (boundary). Admin rights are granted by a script and every change is in the audit log. An admin who signs in with Google has Google's second factor.

## Hosting and delivery

- **One AWS environment, sized small** (boundary). High availability and data protection are settings, off by default, so the stack can be removed with one command.
- **The site is served on its CloudFront address** (boundary). A domain of its own needs a certificate in a region the account may not be allowed to use.
- **No preview deployments** (boundary). Every pull request is tested against a production build.
- **ESLint is held at version 9** (gap) because of a plugin constraint.

## Not yet verified

- **Google sign-in** (gap) is tested only up to the provider's boundary.
- **Photo upload** (gap) is untested against the real bucket.
- **A card payment through Stripe's hosted page** (gap) is not automated: the page runs a bot check.
- **Screen reader** (gap): the main journeys have not been read with one.
- **Legal review** (gap): consumer-law and data-protection content has not had one.

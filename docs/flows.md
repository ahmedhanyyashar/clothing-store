# User flows

How each journey runs, including what happens when something goes wrong. Acceptance criteria are in [requirements.md](requirements.md) and are not repeated here; each flow names the requirements it covers. Terms follow [domain.md](domain.md).

## Sitemap

```mermaid
flowchart LR
  subgraph everyone["Everyone"]
    home["/ Home"]
    shop["/shop"]
    product["/products/:id"]
    cart["/cart"]
    info["/about, /contact, /privacy, /terms, /cookies"]
    auth["/sign-in, /sign-up, /forgot-password, /reset-password"]
  end
  subgraph shoppers["Signed-in shoppers"]
    checkout["/checkout"]
    account["/account"]
    settings["/account/settings"]
    addresses["/account/addresses, /new, /:id"]
    orders["/account/orders, /:number"]
  end
  subgraph admins["Admins"]
    dash["/admin"]
    aorders["/admin/orders, /:number"]
    aproducts["/admin/products, /new, /:id"]
    audit["/admin/audit"]
  end
```

A visitor who opens a shopper page is sent to sign in and then back. Anyone else who opens an admin page gets "not found".

## F1 Find and view a product

Actor: visitor or shopper. Requirements: CAT-01 to CAT-09.

1. Open the home page or the shop.
2. Filter by category and type, search by name, sort. Every choice is in the address, so a view can be shared.
3. Page through the results.
4. Open a product to see photos, price, colors and the availability of each size.

## F2 Fill the cart

Actor: visitor or shopper. Requirements: CART-01 to CART-07.

1. On a product page choose a size and a quantity, then add.
2. The header count updates. The cart opens as a drawer or on its own page.
3. Change quantities or remove lines; the subtotal follows.

The cart shows current prices and stock every time it opens, so a line can change under the shopper: a price moves, a quantity is cut to what is left, or a line is flagged and left out because its size sold out.

## F3 Create an account

Actor: visitor. Requirements: ACC-01 to ACC-04, ACC-10.

```mermaid
sequenceDiagram
  autonumber
  actor V as Visitor
  participant A as Shop
  participant M as Email

  V->>A: Sign up (name, email, password)
  A-->>V: Same answer whether or not the email is known
  A-)M: Verification link
  V->>M: Open the link
  M->>A: Link followed
  A->>A: Mark email verified
  V->>A: Sign in
  A-->>V: Go to the page originally wanted
```

With Google sign-in the provider vouches for the email and the account is created or matched on it, so there is no separate verification step. An unverified account that tries to sign in is refused and sent a new link. Too many attempts are refused with a request to try later. The sign-in page also offers one-click sign-in as a sample shopper or sample admin (ACC-11).

## F4 Sign in, recover and manage the account

Actor: shopper. Requirements: ACC-03, ACC-05 to ACC-09.

Signing in and out, changing the name and changing the password are short and need no diagram. Two parts are worth showing.

**Forgotten password.** The shop must not reveal whether an address has an account, and every session must end once the password changes.

```mermaid
sequenceDiagram
  autonumber
  actor S as Shopper
  participant A as Shop
  participant M as Email

  S->>A: Request a reset for an email
  A-->>S: Same answer for any email
  A-)M: Reset link, only if the account exists
  S->>M: Open the link
  M->>A: Link followed
  S->>A: Choose a new password
  A->>A: Save, invalidate the link, end all sessions
  A-->>S: Sign in with the new password
```

**Deleting the account** asks for the password again, or a fresh sign-in for someone who uses only Google. It is refused while an order is pending, confirmed or shipped; otherwise the account goes and past orders remain with the personal details removed.

## F5 Manage delivery addresses

Actor: shopper. Requirements: ADR-01 to ADR-07.

1. Open Addresses and add, edit, delete or choose the default.
2. The form follows the country: its regions, its postal code format and its phone rules. Problems appear beside the field.

A fourth address is refused with the reason. An address added from checkout returns the shopper to checkout.

## F6 Check out and place an order

Actor: shopper. Requirements: ORD-01 to ORD-07, ORD-11, ORD-12.

```mermaid
flowchart TD
  start([Shopper opens checkout]) --> signed{Signed in?}
  signed -- no --> signin[Sign in, cart kept, return here]
  signin --> addr
  signed -- yes --> addr{Address chosen?}
  addr -- no --> add[Add an address, return here]
  add --> place
  addr -- yes --> place[Place order with a payment method]
  place --> check{Every line can be bought as asked?}
  check -- no --> report[No order made, nothing changed, each line named with what is left]
  check -- yes --> repeat{Same checkout sent before?}
  repeat -- yes --> same([Return the order already made])
  repeat -- no --> take[Take stock, create the order]
  take --> method{Payment method}
  method -- cash --> cash([Order page, confirmation email])
  method -- card --> card([Continue to F7])
```

The shop reads prices and stock itself at the moment of placing; the browser sends only products, sizes, quantities, the address and the method. All lines succeed together or none does.

## F7 Pay by card

Actor: shopper. Requirements: PAY-01 to PAY-11.

A card order is created first and holds its stock while the shopper pays on the provider's hosted page. Only the provider's confirmation, never the shopper's return to the shop, marks the order paid.

### Paying

```mermaid
sequenceDiagram
  autonumber
  actor S as Shopper
  participant A as Shop
  participant P as Payment provider

  S->>A: Place order (card)
  A->>A: Create order, take stock
  A->>P: Create payment page for the order
  P-->>A: Payment page address
  A-->>S: Redirect to payment page
  S->>P: Pay
  P-->>S: Redirect to the order page
  S->>A: Open order page
  A-->>S: "Confirming your payment"
  P->>A: Payment confirmed (signed event)
  A->>A: Verify signature, amount and currency
  A->>A: Mark paid, confirm order, apply once
  A-->>S: Order page updates to paid and confirmed
  A-)S: Confirmation email
```

The order page asks the shop again by itself while it waits. The shopper can close the page at any point; the order carries on without them.

### How an order that is not confirmed ends

```mermaid
flowchart TD
  start([Card order placed, stock held]) --> page{Payment page opened?}
  page -- no --> released[Order cancelled, stock released, shopper told nothing was charged]
  page -- yes --> paid{Paid within about 30 minutes?}
  paid -- yes --> msg{Confirmation received?}
  msg -- yes --> done([Paid and confirmed])
  msg -- "no, lost or late" --> ask[Shop asks the provider for the payment's state]
  ask --> done
  paid -- no --> expire[Payment page expires, order cancelled, stock returned]
  expire --> late{Payment arrives later?}
  late -- no --> closed([Cancelled, nothing owed])
  late -- yes --> refund[Refund automatically]
  refund --> refunded([Cancelled and refunded])
```

Before it expires, the shopper can reopen the same payment page with "Pay now"; asking again never makes a second page. A payment that does not match the order's amount or currency is not applied and is raised to an operator.

## F8 Follow and cancel an order

Actor: shopper. Requirements: ORD-08 to ORD-10.

1. Open Orders for the list, then an order for its items, totals, address, payment and status.
2. While the order is pending (a cash order, or an unpaid card order), cancel it and its stock returns. After confirmation only an admin can cancel.

Another person's order number is "not found", as if it did not exist.

## F9 Fulfil orders

Actor: admin. Requirements: AOR-01 to AOR-07, ADM-01.

An admin finds an order by status, number, recipient or customer email, then opens it to see the customer, address, items, payment and history. The page offers only the steps allowed now, following the order status rules in [domain.md](domain.md); the customer is emailed after shipping, delivery or cancellation, and every step is audited.

Cancelling is the step with consequences, because money may have to move:

```mermaid
flowchart TD
  start([Admin cancels an order]) --> allowed{Still cancellable?}
  allowed -- no --> told[Told the order has moved on, nothing changes]
  allowed -- yes --> back[Cancel, return stock, audit]
  back --> paid{Paid by card?}
  paid -- no --> done([Cancelled, customer emailed])
  paid -- yes --> refund[Refund the payment]
  refund --> ok{Refund made?}
  ok -- yes --> refunded([Cancelled and refunded])
  ok -- no --> owed[Cancelled, refund owed]
  owed --> retry[Admin chooses Retry refund]
  retry --> refund
```

Two admins acting on the same order at once get one result: the first step is applied and the second is told it is no longer possible. A refund is made once however often it is retried.

## F10 Manage products

Actor: admin. Requirements: APR-01 to APR-09.

Adding, editing and deleting a product work from a form with the product's details, price, sizes with their stock, colors and photos. Deleting asks first and leaves placed orders untouched. Two parts need a closer look.

**Saving a change** must not overwrite a sale that happened while the form was open:

```mermaid
flowchart TD
  start([Admin saves the product form]) --> files{Newly uploaded photos present and valid?}
  files -- no --> refuse1[Refused, nothing saved]
  files -- yes --> stock{Stock still as it was when the form loaded?}
  stock -- no --> refuse2[Nothing saved, told to reload]
  stock -- yes --> save[Save changes, audit them]
  save --> clean([Removed photos' files deleted])
```

Only a stock number the admin actually changed is compared; an untouched size takes whatever it holds now.

**Uploading a photo** goes straight to storage, so image data never passes through the shop:

```mermaid
sequenceDiagram
  autonumber
  actor D as Admin
  participant B as Browser
  participant A as Shop
  participant S as Storage

  D->>B: Choose a photo
  B->>B: Check type and size
  B->>A: Ask for permission to upload
  A->>A: Confirm the person is an admin
  A-->>B: One-time signed form with a name chosen by the shop
  B->>S: Upload the file
  S->>S: Refuse if empty, over 5 MB or the wrong type
  D->>A: Save the product
  A->>S: Read the file's first bytes
  A->>A: Refuse if it is not the image type it claims
```

Files that nothing refers to, such as uploads never saved, are removed later by the operator's clean-up.

## F11 Oversee the shop

Actor: admin. Requirements: ADM-03 to ADM-05.

The dashboard shows revenue, waiting orders, customers, products, best sellers and low stock. The audit log lists every change by an admin or operator, newest first. A figure that cannot be loaded shows an error, never zero.

## F12 Grant admin rights

Actor: operator. Requirements: ADM-01, ADM-02.

1. Run the grant command for an existing account with a verified email.
2. The change is audited. Revoking works the same way, and the last admin is protected unless the operator forces it.

## F13 Choose privacy settings

Actor: visitor or shopper. Requirements: PRV-01 to PRV-05.

1. A first visit shows the consent banner with two equal choices. Nothing optional loads before the visitor allows it.
2. The choice can be changed from the footer at any time.
3. The legal, about and contact pages are reached from the footer.

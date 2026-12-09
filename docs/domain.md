# Domain model

The words the product uses, the things it keeps, and the rules that always hold. Requirements refer to these terms and use them in this sense only.

## Glossary

| Term                 | Meaning                                                                                                                                      |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| **Visitor**          | Someone not signed in.                                                                                                                       |
| **Shopper**          | A signed-in person with the `USER` role. Buys and manages their own account.                                                                 |
| **Admin**            | A signed-in person with the `ADMIN` role. Runs the shop.                                                                                     |
| **Operator**         | A person with access to the deployment. Grants admin rights and runs maintenance commands; has no account in the shop.                       |
| **Product**          | An item for sale: name, description, price, category, type, photos, colors and sizes.                                                        |
| **Category**         | Who a product is for: men, women, children.                                                                                                  |
| **Type**             | What a product is: t-shirts, shirts, hoodies, jackets, jeans, shoes.                                                                         |
| **Size**             | A label (S, M, 42 …) of a product together with its **stock**. A size is identified by its label within its product.                         |
| **Stock**            | Units of one size available to sell. Never negative.                                                                                         |
| **Sold out**         | A size with no stock. A product is **in stock** while any size has stock.                                                                    |
| **Photo**            | An image of a product, in order; the first is the main photo.                                                                                |
| **Cart**             | What a visitor or shopper intends to buy, kept in their browser. Holds only product, size and quantity. Not a record in the shop's database. |
| **Cart line**        | One product in one size with a quantity.                                                                                                     |
| **Address**          | A saved delivery address belonging to a shopper.                                                                                             |
| **Order**            | A shopper's purchase, placed once. A permanent record, independent of later changes to products and addresses.                               |
| **Order item**       | One purchased line of an order: a copy of the product's name, size, image and unit price, with the quantity.                                 |
| **Order number**     | The random, readable public identifier of an order, such as `CS-7K2M9QXD`.                                                                   |
| **Payment method**   | How the shopper pays: **card** (on the provider's hosted page) or **cash on delivery**.                                                      |
| **Payment status**   | Where the money is: pending, paid, refunded, or failed (see below).                                                                          |
| **Payment provider** | The external service that takes card payments and refunds (Stripe).                                                                          |
| **Payment event**    | A signed message from the payment provider saying something happened to a payment.                                                           |
| **Refund**           | Returning a paid amount to the shopper's card.                                                                                               |
| **Shipping fee**     | A flat fee added to an order, waived when the subtotal reaches the free-shipping amount.                                                     |
| **Audit entry**      | A permanent, readable record of one change made by an admin or operator.                                                                     |
| **Assistant**        | The optional chat that answers questions about the catalog and the shopper's orders (version 2).                                             |

## Entities

```mermaid
erDiagram
  USER ||--o{ ADDRESS : saves
  USER ||--o{ ORDER : places
  USER ||--o{ SESSION : has
  USER ||--o{ LINKED_ACCOUNT : signs_in_with
  PRODUCT ||--o{ SIZE : offered_in
  PRODUCT ||--o{ COLOR : comes_in
  PRODUCT ||--o{ PHOTO : shown_by
  ORDER ||--|{ ORDER_ITEM : contains
  ORDER_ITEM }o--o| PRODUCT : copied_from
  USER ||--o{ AUDIT_ENTRY : performs
  ORDER ||--o{ PAYMENT_EVENT : receives
```

| Entity                | Key facts                                                                                                                                                                       |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **User**              | Email (unique, verified, never changed), name, role, password or Google link. Deleting a user keeps their orders, anonymised.                                                   |
| **Product**           | Price in whole cents. At most four photos. Deleting a product keeps order items that were copied from it.                                                                       |
| **Size**              | Label unique within its product, stock, position.                                                                                                                               |
| **Address**           | Belongs to one user; at most 3 per user; exactly one default when any exist.                                                                                                    |
| **Order**             | Number, status, payment method, payment status, subtotal, shipping, total, delivery address copy, placed/paid/cancelled/refunded times, a key that makes placing it idempotent. |
| **Order item**        | Name, size, image, unit price, quantity: copies, not references.                                                                                                                |
| **Payment event**     | Provider event id stored with its effects so that each is applied once.                                                                                                         |
| **Audit entry**       | Actor (name kept even if the account goes), action, target, readable summary, time.                                                                                             |
| **Conversation** (v2) | A signed-in shopper's saved chat with the assistant, at most 20 kept.                                                                                                           |

## Invariants

These hold at every moment, whatever the load:

1. **Money:** every amount is a whole number of cents. Total = subtotal + shipping. Shipping is zero when the subtotal reaches the free-shipping amount.
2. **Stock:** a size's stock is never below zero. It decreases only when an order is placed and increases only when an order is cancelled, once per order.
3. **Order immutability:** after placing, an order's items, prices and address never change.
4. **Order ownership:** a shopper reads only their own orders and addresses.
5. **Payment truth:** `paid` is set only from a verified payment event or a verified query to the provider; amount and currency must match the order.
6. **Once:** a payment event is applied once; a refund is made once; stock returns once; a checkout submitted twice makes one order.
7. **Audit:** an admin or operator change and its audit entry are saved together or not at all.
8. **Admin rights:** only an operator command creates or removes an admin; at least one admin remains unless forced.

## Order status

```mermaid
stateDiagram-v2
  [*] --> Pending
  Pending --> Confirmed: card paid, or admin confirms cash order
  Pending --> Cancelled: shopper, admin, or unpaid card expiry
  Confirmed --> Shipped: admin
  Confirmed --> Cancelled: admin
  Shipped --> Delivered: admin
  Delivered --> [*]
  Cancelled --> [*]
```

An order never moves backwards. Delivered and cancelled are final. A shopper may cancel only while pending.

## Payment status

| Status       | Meaning                                                            | Reached when                                                               |
| ------------ | ------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| **Pending**  | Not paid yet: a card payment in progress, or cash still to collect | Order placed                                                               |
| **Paid**     | Money received                                                     | Verified card payment, or cash order delivered                             |
| **Failed**   | A card order that closed without being paid                        | Unpaid card order cancelled or expired                                     |
| **Refunded** | A paid amount returned to the shopper                              | Refund made after a paid order is cancelled, or a late payment is refunded |

A cancelled order whose payment status is still **paid** means a refund is owed and has not been made.

## Rules that belong to the domain (not to a screen)

- **Pricing:** prices include tax; shipping is the only addition to the subtotal.
- **Delivery countries and address formats:** one table of countries, each with its regions, postal code format and phone rules.
- **Limits:** 3 addresses per shopper; 4 photos per product; 10 units per cart line; 50 cart lines; 12 products per shop page; 20 rows per admin list (25 in the audit log).
- **Time:** an unpaid card order is held about half an hour; a photo can be attached for 12 hours after upload; an unused photo file is removed once it is over a day old.

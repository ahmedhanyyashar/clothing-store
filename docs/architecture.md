# Architecture

What the system is made of, how the parts depend on each other, and where it runs. Rules for writing code inside this structure are in [CONTRIBUTING.md](../CONTRIBUTING.md#engineering-standards). Individual choices and their reasons are recorded in [decisions.md](decisions.md).

## Context

```mermaid
flowchart LR
  shopper([Visitor / Shopper])
  admin([Admin])
  operator([Operator])
  shop[["Clothing Store"]]
  stripe[(Payment provider)]
  google[(Google sign-in)]
  mail[(Mail service)]
  analytics[(Google Analytics)]
  ai[(AI provider, version 2)]

  shopper -->|browse, order, pay| shop
  admin -->|fulfil, manage| shop
  operator -->|deploy, grant admin, maintain| shop
  shop -->|payment pages, refunds| stripe
  stripe -->|signed payment events| shop
  shop -->|sign-in| google
  shop -->|email| mail
  shopper -.->|only after consent| analytics
  shop -.->|assistant| ai
```

The shop depends on four outside services in version 1: the payment provider, Google for sign-in, a mail service and optional analytics. Each is reached through one module, so a provider can be replaced or faked in tests without touching the rest.

## Containers

```mermaid
flowchart TB
  browser["Browser<br/>React pages, cart in local storage"]
  subgraph aws["AWS"]
    cdn["CDN (site and photos)"]
    subgraph server["One server"]
      app["Application container<br/>pages, server actions, route handlers"]
      db[("PostgreSQL container")]
    end
    bucket[("Photo bucket")]
  end
  stripe[(Payment provider)]

  browser --> cdn --> app
  app --> db
  app -->|signed upload form, deletes| bucket
  browser -->|photo upload, signed form| bucket
  cdn -->|photo reads| bucket
  app <--> stripe
```

| Container              | Responsibility                                                                                                                    |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| **Browser**            | Renders pages, holds the cart (product, size, quantity only), validates forms for convenience, uploads photos straight to storage |
| **Application server** | One deployable. Renders pages, runs server actions and route handlers, enforces every rule, talks to the other containers         |
| **PostgreSQL**         | The only store of business data: products, stock, orders, accounts, audit. Source of truth                                        |
| **Photo bucket**       | Product photo files, private, served through the CDN                                                                              |
| **CDN**                | Terminates HTTPS, the only way in; the server accepts web traffic only from the CDN                                               |

Nothing the browser holds is trusted. Prices, stock, totals, roles and payment state are decided on the server from the database every time.

## Application structure

The application server is one codebase in strict layers. A layer may use only the layers below it.

```mermaid
flowchart TB
  app["app/ (routes)<br/>pages, layouts, route handlers: compose features, no business logic"]
  composed["Composing features<br/>checkout, account, admin, assistant"]
  domain["Domain features<br/>payments, orders, cart"]
  base["Base features<br/>auth, catalog, address, consent"]
  lib["lib/ (shared)<br/>database client, email, logger, storage, formatting, security headers"]

  app --> composed --> domain --> base --> lib
  app --> domain
  app --> base
  composed --> base
```

| Layer                  | Holds                                                                                                                                                                            | May use                                                                                                                               |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| **`app/`**             | Routes. Reads the request, checks access, calls a feature, renders its components                                                                                                | Everything below                                                                                                                      |
| **Composing features** | Journeys that join several domains: checkout (cart, address, orders, payments), account (auth, address, orders, payments), admin (catalog, address, orders, payments), assistant | Domain and base features, `lib/`                                                                                                      |
| **Domain features**    | One business capability each: **orders** (place, cancel, statuses, queries), **payments** (provider sessions, events, refunds), **cart** (the cart and its pricing view)         | Base features, `lib/`; and each other only as the dependency table in [standards.md](../CONTRIBUTING.md#engineering-standards) allows |
| **Base features**      | Capabilities others build on: **auth** (identity, sessions, guards), **catalog** (products), **address**, **consent**                                                            | `lib/`; and each other only as the dependency table in [standards.md](../CONTRIBUTING.md#engineering-standards) allows                |
| **`lib/`**             | Code with no knowledge of the shop's features                                                                                                                                    | Nothing from features                                                                                                                 |

Two consequences that shape the code:

- **A feature never calls upward or sideways into a peer that depends on it.** Where two capabilities must work together, a feature above them composes the two. For example, placing a card order creates the order (orders) and then opens the payment page (payments); the code that does both belongs to checkout, so orders and payments never depend on each other in a circle.
- **Components do not reach the database.** They receive data from the route or call a server action. This keeps every rule on the server side of the boundary.

## Runtime and delivery

```mermaid
flowchart LR
  dev[Developer] -->|pull request| ci
  subgraph ci["CI"]
    gates["format, lint, types, unit, component, integration, end-to-end, accessibility, performance"]
  end
  ci -->|merge to main| build["Build image per commit"]
  build --> registry[Image registry]
  registry --> migrate["Run database migrations"]
  migrate -->|fails| kept([Running version kept])
  migrate -->|succeeds| rollout["Restart the app on the new image"]
  rollout --> live([Live])
```

Environments:

| Environment    | Purpose                            | Data                                                                    |
| -------------- | ---------------------------------- | ----------------------------------------------------------------------- |
| **Local**      | Development                        | Local containers: database, mail catcher, storage, payment API stand-in |
| **Test**       | Automated tests, separate database | Created and reset by the tests                                          |
| **Production** | The live shop                      | Cloud database, bucket and payment account                              |

Production is one ARM server (`t4g.micro`, 1 GB) in a public subnet, running the application and PostgreSQL as two containers on a private Docker network. The server accepts web traffic only from the CDN's addresses, the database port is not published, and the server is managed through Systems Manager, so no administration port is open. The app and the database together use about 600 of the 900 MiB the server has available (measured by `infra/server/measure-memory.sh`; [infra/README.md](../infra/README.md) has the figures). The cost is in. The infrastructure is defined as code and changed only through it.

## Cross-cutting design

| Concern                  | Approach                                                                                                                                       |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| **Authorization**        | Checked on the server in every page, action and route that needs it; redirects and client roles are display only                               |
| **Consistency**          | A change that spans several rows runs in one transaction; stock changes use guarded updates; competing writers take row locks in a fixed order |
| **Idempotency**          | Placing an order carries a key; each payment event id is stored with its effects; a refund uses a stable key                                   |
| **External calls**       | Never inside a transaction, except a refund, whose event is marked handled only after it succeeds                                              |
| **Payment confirmation** | Only a verified provider event, or a verified query to the provider, changes payment state                                                     |
| **Configuration**        | Read once, validated at start-up, from a single module                                                                                         |
| **Observability**        | Structured logs, health and readiness endpoints, errors logged with route and request                                                          |
| **Security headers**     | Every response carries a nonce-based content security policy                                                                                   |
| **Uploads**              | Direct to storage with a one-time signed form; the server re-inspects the file before using it                                                 |

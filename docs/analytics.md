# Visitor analytics

The shop can send anonymous visitor events to PostHog. It is off unless a project key is set, and even then it starts only after the visitor chooses "Allow analytics" in the cookie banner. It sits beside Google Analytics and shares the same choice: "Essential only" keeps both off, and "Cookie settings" withdraws both.

The analytics wrapper (`src/lib/analytics.ts`) reads the same consent cookie as the Google Analytics gate. It starts PostHog when analytics is allowed and stops it when the choice is withdrawn; allowing again in the same page session resumes capturing. No component has to be mounted first.

## What is collected

- A page view for each route change, with the path only. The query string is never sent, so search words and filters stay out.
- The events below, each with at most three properties.
- A `product` property on every event, set to `clothing-store`.
- The browser's own request data that PostHog reads on receipt (browser, operating system, screen size). The IP address is not stored.

## What is not collected

- No cookie and no localStorage entry. PostHog runs in cookieless mode: it derives a daily visitor id on its server from the request, so a visit can be followed across page loads with nothing stored in the browser.
- No names, emails, addresses, order numbers, ids of people, or free text. The assistant event carries no message text.
- No autocapture of clicks or input values.
- No session replay, unless it is switched on (below). When on, every input and all text is masked.
- No identification of visitors.

## Environment variables

| Variable                     | Purpose                                                      |
| ---------------------------- | ------------------------------------------------------------ |
| `NEXT_PUBLIC_POSTHOG_KEY`    | PostHog project key; no analytics code or address without it |
| `NEXT_PUBLIC_POSTHOG_HOST`   | Where events go; defaults to `https://eu.i.posthog.com`      |
| `NEXT_PUBLIC_POSTHOG_REPLAY` | `1` records sessions with all text and inputs masked         |

The PostHog project must have its cookieless server hash mode setting set to Stateless (project settings, Web analytics), or events from a cookieless browser are rejected. All three are optional and are read when the app is built. With a key set, the Content-Security-Policy allows the host (and, for the PostHog cloud regions, its assets host) in `connect-src`; without a key the policy is unchanged.

## Events

One event per step of the main journey, in funnel order. Every event also carries `product`.

| #   | Event                    | When                                   | Properties                    |
| --- | ------------------------ | -------------------------------------- | ----------------------------- |
| 1   | `product_list_viewed`    | The shop list is shown                 | `results` (number of matches) |
| 2   | `product_viewed`         | A product page is shown                | `category`, `type`            |
| 3   | `cart_item_added`        | "Add to cart" succeeds                 | `size`, `quantity`            |
| 4   | `checkout_started`       | The checkout page is shown with a cart | `items` (number of lines)     |
| 5   | `assistant_message_sent` | A message is sent to the assistant     | none                          |
| 6   | `order_placed`           | The order is created                   | `payment_method`, `items`     |

Page views (`$pageview`) are sent besides these.

## How to turn it off

- For everyone: leave `NEXT_PUBLIC_POSTHOG_KEY` unset and rebuild. No PostHog code is loaded and no PostHog address is allowed.
- For one visitor: "Essential only" in the cookie banner, or "Cookie settings" in the footer to withdraw.

## How to verify

- Build without the key and open the shop: the browser makes no request to PostHog, and the `Content-Security-Policy` header lists no PostHog address.
- Build with a key and a host you control. Before the choice, no request is made. After "Allow analytics", one journey (list, product, add to cart, checkout, assistant message, order) arrives in the funnel order above, each event with `product`.
- In the browser's storage panel, no cookie other than `consent` and no localStorage entry is added by analytics.
- When driving the app with an automated browser against a real PostHog project, the library drops events from a headless browser: hide `navigator.webdriver` and `navigator.userAgentData`, and set a user agent without `HeadlessChrome`.
- Run `pnpm test`; `src/lib/analytics.test.ts` and `src/features/consent/components/Visitors.test.tsx` cover the key and consent gates, including withdrawing and allowing again.

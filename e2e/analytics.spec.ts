import { createServer, type Server } from "node:http"
import { gunzipSync } from "node:zlib"

import { open } from "./support/flows"
import {
  placeCashOrder,
  readyToCheckOut,
} from "./support/shop"
import { expect, test } from "./support/test"

// the spec reads what the build was made with, not the app's validated env
/* eslint-disable no-restricted-syntax */
const KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY
const HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST ?? ""
/* eslint-enable no-restricted-syntax */

// These need a build made with a key and a receiver on this machine:
// NEXT_PUBLIC_POSTHOG_KEY=phc_test NEXT_PUBLIC_POSTHOG_HOST=http://localhost:4010
test.skip(
  !KEY || !HOST.startsWith("http://localhost:"),
  "the build has no analytics key or no local receiver"
)
test.describe.configure({ mode: "serial" })

type Event = {
  event: string
  properties: Record<string, unknown>
}

const events: Event[] = []
const requests: string[] = []
let receiver: Server

// A receiver that records what the browser sends and keeps nothing else.
test.beforeAll(async () => {
  receiver = createServer((request, response) => {
    const chunks: Buffer[] = []
    request.on("data", (chunk: Buffer) =>
      chunks.push(chunk)
    )
    request.on("end", () => {
      requests.push(new URL(request.url!, HOST).pathname)
      let body = Buffer.concat(chunks)
      if (body[0] === 0x1f && body[1] === 0x8b)
        body = gunzipSync(body)
      try {
        const sent = JSON.parse(body.toString()) as {
          batch?: Event[]
        }
        for (const e of sent.batch ?? []) events.push(e)
      } catch {
        // not an event
      }
      response.writeHead(200, {
        "access-control-allow-origin":
          request.headers.origin ?? "*",
        "access-control-allow-headers": "*",
        "content-type": "application/json",
      })
      response.end("{}")
    })
  })
  await new Promise<void>((resolve) =>
    receiver.listen(Number(new URL(HOST).port), resolve)
  )
})
test.afterAll(() => receiver.close())
test.beforeEach(() => {
  events.length = 0
  requests.length = 0
})

/** The library drops events from an automated browser; the receiver here is ours. */
function looksLikeBrowser(
  page: import("@playwright/test").Page
) {
  void page.addInitScript(() => {
    Object.defineProperty(navigator, "webdriver", {
      get: () => false,
    })
    Object.defineProperty(navigator, "userAgentData", {
      get: () => undefined,
    })
    Object.defineProperty(navigator, "userAgent", {
      get: () =>
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
    })
  })
}

test("nothing is sent before analytics is allowed", async ({
  page,
}) => {
  await open(page, "/shop")
  await page.waitForTimeout(1000)
  expect(requests).toEqual([])
  expect(events).toEqual([])
})

test("one journey sends its events in order, with no cookie, no stored value and no typed text", async ({
  context,
  baseURL,
  page,
  account,
}) => {
  await context.addCookies([
    { name: "consent", value: "granted", url: baseURL! },
  ])
  looksLikeBrowser(page)

  await readyToCheckOut(page, account)
  await page
    .getByRole("button", {
      name: "Open the shopping assistant",
    })
    .click()
  const panel = page.getByRole("region", {
    name: "Shopping assistant",
  })
  await panel
    .getByLabel("Your message")
    .fill("Any hoodies?")
  await panel.getByRole("button", { name: "Send" }).click()
  await expect(
    panel.getByText(/canned reply/)
  ).toBeVisible()
  await panel
    .getByRole("button", { name: "Close the assistant" })
    .click()
  await placeCashOrder(page)

  await expect
    .poll(() => events.map((e) => e.event))
    .toContain("order_placed")
  const names = events
    .map((e) => e.event)
    .filter((n) => !n.startsWith("$"))
  const first = (n: string) => names.indexOf(n)
  const funnel = [
    "product_list_viewed",
    "product_viewed",
    "cart_item_added",
    "checkout_started",
    "assistant_message_sent",
    "order_placed",
  ]
  for (const name of funnel) expect(names).toContain(name)
  const order = funnel.map(first)
  expect(order).toEqual([...order].sort((a, b) => a - b))

  for (const e of events)
    expect(e.properties.product).toBe("clothing-store")
  expect(JSON.stringify(events)).not.toContain(
    "Any hoodies?"
  )
  expect(JSON.stringify(events)).not.toContain(
    account.email
  )
  // the browser never asked for the feature flags
  expect(requests.some((p) => p.startsWith("/flags"))).toBe(
    false
  )

  const stored = await page.evaluate(() => ({
    local: Object.keys(localStorage),
    cookies: document.cookie,
  }))
  expect(
    stored.local.filter((k) => k.startsWith("ph_"))
  ).toEqual([])
  expect(stored.cookies).not.toContain("ph_")
})

test("withdrawing analytics stops the events, and allowing it again resumes them in the same page", async ({
  context,
  baseURL,
  page,
}) => {
  await context.addCookies([
    { name: "consent", value: "granted", url: baseURL! },
  ])
  looksLikeBrowser(page)
  const banner = page.getByRole("region", {
    name: "Cookie consent",
  })
  const main = page.getByRole("navigation", {
    name: "Main",
  })

  await open(page, "/")
  await expect
    .poll(() => events.map((e) => e.event))
    .toContain("$pageview")

  // withdrawn: moving around the page sends nothing
  await page
    .getByRole("button", { name: "Cookie settings" })
    .click()
  await banner
    .getByRole("button", { name: "Essential only" })
    .click()
  await expect(banner).toBeHidden()
  events.length = 0
  await main.getByRole("link", { name: "Shop" }).click()
  await expect(
    page.getByRole("heading", { level: 1 })
  ).toBeVisible()
  await page.waitForTimeout(4000)
  expect(events).toEqual([])

  // allowed again with no reload: the next step is sent
  await page
    .getByRole("button", { name: "Cookie settings" })
    .click()
  await banner
    .getByRole("button", { name: "Allow analytics" })
    .click()
  await expect(banner).toBeHidden()
  await page
    .getByRole("link", { name: "Clothing Store" })
    .first()
    .click()
  await expect
    .poll(() => events.map((e) => e.event))
    .toContain("$pageview")
  for (const e of events)
    expect(e.properties.product).toBe("clothing-store")
})

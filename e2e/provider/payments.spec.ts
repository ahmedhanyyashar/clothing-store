import { execFile } from "node:child_process"
import { promisify } from "node:util"

import type { Page } from "@playwright/test"
import Stripe from "stripe"

import { prisma } from "@/lib/db/client"
import { createProduct } from "@/test/factories"

import {
  createSignedInUser,
  open,
  signOut,
} from "../support/flows"
import { waitForLink } from "../support/mailpit"
import { saveHomeAddress } from "../support/shop"
import { expect, test, type Account } from "../support/test"

// These tests talk to Stripe's real test mode. Stripe's hosted payment page
// asks a bot check, so a payment is made by `stripe trigger`, which makes a
// real paid Checkout Session and sends the real event, here with the order's
// number as its reference. That fixture is two units at $15.00, so the order
// under test costs $30.00: one $25.00 item plus $5.00 shipping.
const TOTAL_CENTS = 3000
const stripe = new Stripe(
  process.env.STRIPE_TEST_SECRET_KEY!
)
const run = promisify(execFile)

/** A signed-in shopper at the checkout with the $25.00 item in the cart. */
async function readyToPay(page: Page, account: Account) {
  const product = await createProduct({
    name: `Contract Tee ${Date.now()}`,
    priceCents: 2500,
    sizes: [{ label: "M", stock: 20 }],
  })
  await createSignedInUser(page, account)
  await saveHomeAddress(page)
  await open(page, `/products/${product.id}`)
  await page.getByText("M", { exact: true }).click()
  await page
    .getByRole("button", { name: "Add to cart" })
    .click()
  await expect(
    page.getByText("Added to your cart.")
  ).toBeVisible()
  await open(page, "/checkout")
  return product
}

/** Chooses card, places the order and returns it once the shop has handed the shopper to Stripe. */
async function payByCard(page: Page, account: Account) {
  await readyToPay(page, account)
  await page
    .getByRole("button", { name: "Pay by card" })
    .click()
  await page.waitForURL(
    /^https:\/\/checkout\.stripe\.com\//
  )
  return prisma.order.findFirstOrThrow({
    where: { user: { email: account.email } },
  })
}

/** Stripe's own paid session and event for an order, as if the shopper had paid. */
async function payAtStripe(number: string) {
  await run(
    "stripe",
    [
      "trigger",
      "checkout.session.completed",
      "--override",
      `checkout_session:client_reference_id=${number}`,
    ],
    {
      env: {
        ...process.env,
        STRIPE_API_KEY: process.env.STRIPE_TEST_SECRET_KEY,
      },
    }
  )
}

const stateOf = async (id: string) =>
  prisma.order.findUniqueOrThrow({ where: { id } })

test("REQ-PAY-01: Stripe accepts the payment page the shop asks for", async ({
  page,
  account,
}) => {
  const order = await payByCard(page, account)

  const session = await stripe.checkout.sessions.retrieve(
    order.stripeSessionId!,
    { expand: ["line_items"] }
  )
  expect(session).toMatchObject({
    status: "open",
    payment_status: "unpaid",
    amount_total: TOTAL_CENTS,
    currency: "usd",
    client_reference_id: order.number,
    customer_email: account.email,
  })
  expect(session.shipping_cost?.amount_total).toBe(500)
  expect(session.line_items?.data).toHaveLength(1)
  const minutes =
    (session.expires_at - Date.now() / 1000) / 60
  expect(minutes).toBeGreaterThan(29)
  expect(minutes).toBeLessThanOrEqual(31)
})

test("REQ-PAY-02, REQ-PAY-03: a real payment event from Stripe confirms the order", async ({
  page,
  account,
}) => {
  const order = await payByCard(page, account)

  await payAtStripe(order.number)

  await expect
    .poll(
      async () => (await stateOf(order.id)).paymentStatus,
      {
        timeout: 60_000,
      }
    )
    .toBe("PAID")
  expect(await stateOf(order.id)).toMatchObject({
    status: "CONFIRMED",
    stripePaymentIntentId: expect.stringMatching(/^pi_/),
  })
  // an id Stripe made, so the event came through the webhook and not a test
  expect(
    await prisma.stripeEvent.count({
      where: {
        id: { startsWith: "evt_" },
        type: "checkout.session.completed",
      },
    })
  ).toBeGreaterThan(0)
  await open(page, `/account/orders/${order.number}?paid=1`)
  await expect(
    page.getByText("Payment received. Thank you!")
  ).toBeVisible()
  await waitForLink(
    account.email,
    new RegExp(`order ${order.number}`)
  )
})

test("REQ-PAY-11: cancelling a paid order refunds the real payment", async ({
  page,
  account,
}) => {
  const order = await payByCard(page, account)
  await payAtStripe(order.number)
  await expect
    .poll(
      async () => (await stateOf(order.id)).paymentStatus,
      {
        timeout: 60_000,
      }
    )
    .toBe("PAID")
  const paid = await stateOf(order.id)

  // the shopper is still on Stripe's page
  await open(page, "/")
  await signOut(page)
  const admin = {
    ...account,
    email: `e2e-admin-${Date.now()}@example.com`,
  }
  await createSignedInUser(page, admin, { admin: true })
  await open(page, `/admin/orders/${order.number}`)
  await page
    .getByRole("button", { name: "Cancel order" })
    .click()
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Cancel order" })
    .click()

  await expect
    .poll(
      async () => (await stateOf(order.id)).paymentStatus,
      {
        timeout: 60_000,
      }
    )
    .toBe("REFUNDED")
  const refunds = await stripe.refunds.list({
    payment_intent: paid.stripePaymentIntentId!,
  })
  expect(refunds.data).toHaveLength(1)
  expect(refunds.data[0]).toMatchObject({
    amount: TOTAL_CENTS,
    status: expect.stringMatching(/succeeded|pending/),
  })
})

test("REQ-PAY-09: an order whose event was lost is settled by asking Stripe", async ({
  page,
  account,
}) => {
  const order = await payByCard(page, account)
  await payAtStripe(order.number)
  await expect
    .poll(
      async () => (await stateOf(order.id)).paymentStatus,
      {
        timeout: 60_000,
      }
    )
    .toBe("PAID")

  // put the order back as it was before any event, pointing at the paid session
  const sessions = await stripe.checkout.sessions.list({
    limit: 20,
  })
  const session = sessions.data.find(
    (s) =>
      s.client_reference_id === order.number &&
      s.payment_status === "paid"
  )!
  await prisma.$transaction([
    prisma.stripeEvent.deleteMany(),
    prisma.order.update({
      where: { id: order.id },
      data: {
        status: "PENDING",
        paymentStatus: "PENDING",
        paidAt: null,
        stripePaymentIntentId: null,
        stripeSessionId: session.id,
      },
    }),
  ])

  await open(page, `/account/orders/${order.number}?paid=1`)

  await expect(
    page.getByText("Payment received. Thank you!")
  ).toBeVisible()
  expect(await stateOf(order.id)).toMatchObject({
    status: "CONFIRMED",
    paymentStatus: "PAID",
  })
})

test("REQ-PAY-06: cancelling an unpaid order closes its payment page at Stripe", async ({
  page,
  account,
}) => {
  const order = await payByCard(page, account)

  await open(page, `/account/orders/${order.number}`)
  await page
    .getByRole("button", { name: "Cancel order" })
    .click()
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Cancel order" })
    .click()

  await expect
    .poll(async () => (await stateOf(order.id)).status)
    .toBe("CANCELLED")
  await expect
    .poll(
      async () =>
        (
          await stripe.checkout.sessions.retrieve(
            order.stripeSessionId!
          )
        ).status
    )
    .toBe("expired")
})

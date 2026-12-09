import { randomUUID } from "node:crypto"

import type Stripe from "stripe"
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"

import { prisma } from "@/lib/db/client"
import { createCardOrder } from "@/test/factories"
import { resetDb } from "@/test/reset-db"

import {
  PAYMENT_WINDOW_MS,
  RECONCILE_AFTER_MS,
  reconcileCardOrder,
  reconcilePendingCardOrders,
} from "./reconcile"
import { stripe } from "./stripe"
import { handleStripeEvent } from "./webhook"

type Order = Awaited<
  ReturnType<typeof createCardOrder>
>["order"]

beforeEach(resetDb)
afterEach(() => vi.restoreAllMocks())

const stockOf = async (productId: string) =>
  (
    await prisma.productSize.findFirstOrThrow({
      where: { productId, label: "M" },
    })
  ).stock

const reload = (order: Order) =>
  prisma.order.findUniqueOrThrow({
    where: { id: order.id },
  })

/** Gives the order the payment page Stripe would have made for it. */
async function withSession(order: Order, ageMs = 0) {
  const sessionId = `cs_test_${randomUUID()}`
  await prisma.order.update({
    where: { id: order.id },
    data: {
      stripeSessionId: sessionId,
      placedAt: new Date(Date.now() - ageMs),
    },
  })
  return sessionId
}

/** What Stripe says about a payment page. */
function stripeSays(
  order: Order,
  sessionId: string,
  state: Partial<Stripe.Checkout.Session>
) {
  return vi
    .spyOn(stripe.checkout.sessions, "retrieve")
    .mockResolvedValue({
      id: sessionId,
      object: "checkout.session",
      client_reference_id: order.number,
      metadata: {
        orderId: order.id,
        orderNumber: order.number,
      },
      status: "open",
      payment_status: "unpaid",
      amount_total: order.totalCents,
      currency: "usd",
      payment_intent: `pi_${randomUUID()}`,
      ...state,
    } as unknown as Stripe.Response<Stripe.Checkout.Session>)
}

const paid = {
  status: "complete",
  payment_status: "paid",
} as const
const expired = { status: "expired" } as const

describe("REQ-PAY-09: an order whose events never arrived", () => {
  it("is confirmed when Stripe says the payment page was paid", async () => {
    const { order } = await createCardOrder()
    stripeSays(order, await withSession(order), paid)

    expect(await reconcileCardOrder(order.id)).toEqual({
      outcome: "paid",
      orderId: order.id,
    })
    expect(await reload(order)).toMatchObject({
      status: "CONFIRMED",
      paymentStatus: "PAID",
      stripePaymentIntentId: expect.stringMatching(/^pi_/),
    })
  })

  it("is settled once, and the event arriving afterwards changes nothing", async () => {
    const { order, product } = await createCardOrder()
    const sessionId = await withSession(order)
    stripeSays(order, sessionId, paid)

    await reconcileCardOrder(order.id)
    const settled = await reload(order)
    expect(await reconcileCardOrder(order.id)).toEqual({
      outcome: "ignored",
    })

    await handleStripeEvent({
      id: `evt_${randomUUID()}`,
      type: "checkout.session.completed",
      data: {
        object: {
          id: sessionId,
          client_reference_id: order.number,
          payment_status: "paid",
          amount_total: order.totalCents,
          currency: "usd",
          payment_intent: settled.stripePaymentIntentId,
        },
      },
    })

    expect(await reload(order)).toMatchObject({
      status: "CONFIRMED",
      paymentStatus: "PAID",
      paidAt: settled.paidAt,
    })
    expect(await stockOf(product.id)).toBe(8)
  })

  it("is cancelled with its stock back when Stripe says the page expired", async () => {
    const { order, product } = await createCardOrder(2)
    stripeSays(order, await withSession(order), expired)

    await reconcileCardOrder(order.id)

    expect(await reload(order)).toMatchObject({
      status: "CANCELLED",
      paymentStatus: "FAILED",
    })
    expect(await stockOf(product.id)).toBe(10)
  })

  it("is left alone while the payment page is still open", async () => {
    const { order, product } = await createCardOrder()
    stripeSays(order, await withSession(order), {
      status: "open",
    })

    expect(await reconcileCardOrder(order.id)).toEqual({
      outcome: "ignored",
    })
    expect(await reload(order)).toMatchObject({
      status: "PENDING",
      paymentStatus: "PENDING",
    })
    expect(await stockOf(product.id)).toBe(8)
  })

  it("is left alone when the payment is not complete yet, and settled when it is", async () => {
    const { order } = await createCardOrder()
    const sessionId = await withSession(order)

    stripeSays(order, sessionId, {
      status: "complete",
      payment_status: "unpaid",
    })
    await reconcileCardOrder(order.id)
    expect((await reload(order)).paymentStatus).toBe(
      "PENDING"
    )

    stripeSays(order, sessionId, paid)
    await reconcileCardOrder(order.id)
    expect((await reload(order)).paymentStatus).toBe("PAID")
  })

  it("is refunded when it was cancelled before the payment was found", async () => {
    const { order } = await createCardOrder()
    const sessionId = await withSession(order)
    await prisma.order.update({
      where: { id: order.id },
      data: {
        status: "CANCELLED",
        cancelledAt: new Date(),
      },
    })
    stripeSays(order, sessionId, paid)

    await reconcileCardOrder(order.id)

    expect(await reload(order)).toMatchObject({
      status: "CANCELLED",
      paymentStatus: "REFUNDED",
    })
  })

  it("does not accept a payment for the wrong amount", async () => {
    const { order } = await createCardOrder()
    stripeSays(order, await withSession(order), {
      ...paid,
      amount_total: order.totalCents - 1,
    })

    expect(await reconcileCardOrder(order.id)).toEqual({
      outcome: "ignored",
    })
    expect(await reload(order)).toMatchObject({
      status: "PENDING",
      paymentStatus: "PENDING",
    })
  })

  it("stays pending, to be tried again, when Stripe cannot be reached", async () => {
    const { order } = await createCardOrder()
    const sessionId = await withSession(order)
    vi.spyOn(
      stripe.checkout.sessions,
      "retrieve"
    ).mockRejectedValueOnce(new Error("network"))

    expect(await reconcileCardOrder(order.id)).toEqual({
      outcome: "ignored",
    })
    expect((await reload(order)).status).toBe("PENDING")

    stripeSays(order, sessionId, paid)
    await reconcileCardOrder(order.id)
    expect((await reload(order)).status).toBe("CONFIRMED")
  })

  it("is not asked about at Stripe when it is not a card order waiting for payment", async () => {
    const { order } = await createCardOrder()
    await withSession(order)
    await prisma.order.update({
      where: { id: order.id },
      data: { paymentMethod: "CASH_ON_DELIVERY" },
    })
    const retrieve = vi.spyOn(
      stripe.checkout.sessions,
      "retrieve"
    )

    await reconcileCardOrder(order.id)

    expect(retrieve).not.toHaveBeenCalled()
  })
})

describe("REQ-PAY-06: the scheduled settlement of waiting card orders", () => {
  it("settles an old order with a payment page and leaves a young one", async () => {
    const old = (await createCardOrder()).order
    const young = (await createCardOrder()).order
    const oldSession = await withSession(
      old,
      RECONCILE_AFTER_MS + 1000
    )
    await withSession(young, 1000)
    const retrieve = stripeSays(old, oldSession, paid)

    const result = await reconcilePendingCardOrders()

    expect(result).toEqual({ checked: 1, settled: 1 })
    expect(retrieve).toHaveBeenCalledTimes(1)
    expect((await reload(old)).status).toBe("CONFIRMED")
    expect((await reload(young)).status).toBe("PENDING")
  })

  it("releases an order that never got a payment page once its window has passed", async () => {
    const { order, product } = await createCardOrder(2)
    await prisma.order.update({
      where: { id: order.id },
      data: {
        placedAt: new Date(
          Date.now() - PAYMENT_WINDOW_MS - 1000
        ),
      },
    })

    expect(await reconcilePendingCardOrders()).toEqual({
      checked: 1,
      settled: 1,
    })
    expect(await reload(order)).toMatchObject({
      status: "CANCELLED",
      paymentStatus: "FAILED",
    })
    expect(await stockOf(product.id)).toBe(10)
  })

  it("keeps an order without a payment page while its window is open", async () => {
    const { order } = await createCardOrder()
    await prisma.order.update({
      where: { id: order.id },
      data: {
        placedAt: new Date(
          Date.now() - RECONCILE_AFTER_MS - 1000
        ),
      },
    })

    expect(await reconcilePendingCardOrders()).toEqual({
      checked: 1,
      settled: 0,
    })
    expect((await reload(order)).status).toBe("PENDING")
  })
})

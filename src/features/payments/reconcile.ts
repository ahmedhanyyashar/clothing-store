import type Stripe from "stripe"

import { prisma } from "@/lib/db/client"
import { logger } from "@/lib/logger"

import { announcePayment } from "./notify"
import { stripe } from "./stripe"
import { abandonCardOrder } from "./unpaid"
import {
  handleStripeEvent,
  type WebhookResult,
} from "./webhook"

/** A card order younger than this is left to its payment events. */
export const RECONCILE_AFTER_MS = 5 * 60 * 1000
/** How long a card order may wait for a payment page before it is given up. */
export const PAYMENT_WINDOW_MS = 31 * 60 * 1000

const IGNORED: WebhookResult = { outcome: "ignored" }

/**
 * Settles a card order by asking Stripe what became of its payment page and
 * applying the answer exactly as the matching event would be applied, so a lost
 * event cannot leave the order pending. A paid page confirms the order (or, for
 * an order already cancelled, refunds it); an expired page cancels it; an open
 * page changes nothing.
 */
export async function reconcileCardOrder(
  orderId: string
): Promise<WebhookResult> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      paymentMethod: true,
      status: true,
      paymentStatus: true,
      stripeSessionId: true,
    },
  })
  if (
    !order?.stripeSessionId ||
    order.paymentMethod !== "CARD" ||
    order.paymentStatus !== "PENDING"
  ) {
    return IGNORED
  }

  let session: Stripe.Checkout.Session
  try {
    session = await stripe.checkout.sessions.retrieve(
      order.stripeSessionId
    )
  } catch (error) {
    logger.error("could not read the payment page", error)
    return IGNORED
  }
  if (
    session.status !== "complete" &&
    session.status !== "expired"
  )
    return IGNORED

  try {
    const result = await handleStripeEvent({
      id: `reconcile_${session.id}_${session.status}_${session.payment_status}`,
      type:
        session.status === "complete"
          ? "checkout.session.completed"
          : "checkout.session.expired",
      data: { object: session },
    })
    announcePayment(result)
    return result
  } catch (error) {
    // nothing is marked handled, so the next view or run tries again
    logger.error("could not settle the order", error)
    return IGNORED
  }
}

/**
 * Settles every card order that has waited longer than its events should take:
 * those with a payment page are asked about at Stripe, and those that never got
 * one are released with their stock. For a scheduled run.
 */
export async function reconcilePendingCardOrders(
  limit = 100
) {
  const now = Date.now()
  const waiting = await prisma.order.findMany({
    where: {
      paymentMethod: "CARD",
      status: "PENDING",
      paymentStatus: "PENDING",
      placedAt: { lt: new Date(now - RECONCILE_AFTER_MS) },
    },
    select: {
      id: true,
      stripeSessionId: true,
      placedAt: true,
    },
    orderBy: { placedAt: "asc" },
    take: limit,
  })

  let settled = 0
  for (const order of waiting) {
    if (order.stripeSessionId) {
      const result = await reconcileCardOrder(order.id)
      if (
        result.outcome === "paid" ||
        result.outcome === "processed"
      )
        settled += 1
    } else if (
      order.placedAt.getTime() < now - PAYMENT_WINDOW_MS &&
      (await abandonCardOrder(order.id))
    ) {
      settled += 1
    }
  }
  return { checked: waiting.length, settled }
}

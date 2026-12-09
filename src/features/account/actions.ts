"use server"

import { headers } from "next/headers"

import { auth } from "@/features/auth/auth"
import { requireUser } from "@/features/auth/session"
import { hasActiveOrders } from "@/features/orders/account"
import {
  cancelOrder,
  type CancelResult,
} from "@/features/orders/cancel"
import { expireSession } from "@/features/payments/checkout"
import { prisma } from "@/lib/db/client"

export async function cancelOrderAction(
  number: string
): Promise<CancelResult> {
  const user = await requireUser("/account/orders")
  const result = await cancelOrder(user.id, number)

  if (result === "cancelled") {
    // close the payment page too, so the order cannot be paid afterwards
    const order = await prisma.order.findFirst({
      where: { userId: user.id, number },
      select: { stripeSessionId: true },
    })
    if (order?.stripeSessionId)
      await expireSession(order.stripeSessionId)
  }
  return result
}

export type DeletableResult =
  { ok: true } | { ok: false; message: string }

/** Says in words why the account cannot be deleted yet; the database refuses it as well. */
export async function checkAccountDeletableAction(): Promise<DeletableResult> {
  const user = await requireUser("/account/settings")
  if (await hasActiveOrders(user.id)) {
    return {
      ok: false,
      message:
        "You have an order that is not delivered or cancelled yet. Cancel it or wait for it to arrive, then delete your account.",
    }
  }
  return { ok: true }
}

/** Signs out one of the user's own devices; anyone else's session is "not found". */
export async function revokeSessionAction(
  id: string
): Promise<{ ok: boolean }> {
  await requireUser("/account/settings")
  const requestHeaders = await headers()
  const sessions = await auth.api.listSessions({
    headers: requestHeaders,
  })
  const target = sessions.find(
    (session) => session.id === id
  )
  if (!target) return { ok: false }
  await auth.api.revokeSession({
    headers: requestHeaders,
    body: { token: target.token },
  })
  return { ok: true }
}

/** Signs out every device except the one making the request. */
export async function revokeOtherSessionsAction() {
  await requireUser("/account/settings")
  await auth.api.revokeOtherSessions({
    headers: await headers(),
  })
}

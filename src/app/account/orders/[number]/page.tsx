import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"

import { CancelOrder } from "@/features/account/components/CancelOrder"
import { OrderDelivery } from "@/features/account/components/OrderDelivery"
import { OrderNotices } from "@/features/account/components/OrderNotices"
import { requireUser } from "@/features/auth/session"
import { OrderLines } from "@/features/orders/components/OrderLines"
import { OrderStatusBadge } from "@/features/orders/components/OrderStatusBadge"
import { ORDER_NUMBER_PATTERN } from "@/features/orders/number"
import { getOrder } from "@/features/orders/queries"
import {
  canCustomerCancel,
  ORDER_STATUS_INFO,
} from "@/features/orders/status"
import { reconcileCardOrder } from "@/features/payments/reconcile"
import { isAwaitingCardPayment } from "@/features/payments/status"

export const metadata: Metadata = { title: "Order" }

const dateTime = new Intl.DateTimeFormat("en-US", {
  dateStyle: "long",
  timeStyle: "short",
})

export default async function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ number: string }>
  searchParams: Promise<{ placed?: string; paid?: string }>
}) {
  const { number } = await params
  const user = await requireUser(
    `/account/orders/${number}`
  )
  // a number that cannot exist needs no lookup
  if (!ORDER_NUMBER_PATTERN.test(number)) notFound()

  // someone else's order is indistinguishable from one that does not exist
  let order = await getOrder(user.id, number)
  if (!order) notFound()
  // a card order still waiting is checked with Stripe, so a lost event never
  // leaves the shopper looking at a stale page
  if (isAwaitingCardPayment(order)) {
    const result = await reconcileCardOrder(order.id)
    if (result.outcome !== "ignored")
      order = (await getOrder(user.id, number)) ?? order
  }
  const { placed, paid } = await searchParams

  return (
    <>
      <OrderNotices
        order={order}
        paid={paid}
        placed={placed}
      />

      <div className="space-y-2">
        <p className="text-sm">
          <Link
            href="/account/orders"
            className="underline"
          >
            All orders
          </Link>
        </p>
        <h2 className="flex flex-wrap items-center gap-3 text-xl font-semibold">
          Order {order.number}
          <OrderStatusBadge status={order.status} />
        </h2>
        <p className="text-sm text-muted-foreground">
          Placed {dateTime.format(order.placedAt)}.{" "}
          {ORDER_STATUS_INFO[order.status].description}
        </p>
      </div>

      <OrderLines order={order} />

      <OrderDelivery order={order} />

      {canCustomerCancel(order.status) && (
        <CancelOrder number={order.number} />
      )}
    </>
  )
}

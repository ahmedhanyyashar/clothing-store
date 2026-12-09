import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  CustomerCard,
  DeliveryCard,
  HistoryCard,
  ItemsCard,
  PaymentCard,
} from "@/features/admin/components/AdminOrderPanels"
import { OrderActions } from "@/features/admin/components/OrderActions"
import { availableActions } from "@/features/admin/order-rules"
import { getAdminOrder } from "@/features/admin/orders"
import { requireRole } from "@/features/auth/session"
import { OrderStatusBadge } from "@/features/orders/components/OrderStatusBadge"
import { ORDER_NUMBER_PATTERN } from "@/features/orders/number"
import { ORDER_STATUS_INFO } from "@/features/orders/status"
import { PaymentStatusBadge } from "@/features/payments/components/PaymentStatusBadge"
import { formatPrice } from "@/lib/format"

export const metadata: Metadata = { title: "Order" }

const dateTime = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "medium",
  timeZone: "UTC",
})

export default async function AdminOrderPage({
  params,
}: {
  params: Promise<{ number: string }>
}) {
  const { number } = await params
  await requireRole("ADMIN", `/admin/orders/${number}`)
  if (!ORDER_NUMBER_PATTERN.test(number)) notFound()

  const order = await getAdminOrder(number)
  if (!order) notFound()

  const actions = availableActions(order)
  const paidByCard =
    order.paymentMethod === "CARD" &&
    order.paymentStatus === "PAID"

  return (
    <>
      <div className="space-y-2">
        <p className="text-sm">
          <Link
            href={"/admin/orders"}
            className="underline"
          >
            All orders
          </Link>
        </p>
        <h2 className="flex flex-wrap items-center gap-3 text-xl font-semibold">
          Order {order.number}
          <OrderStatusBadge status={order.status} />
          <PaymentStatusBadge
            method={order.paymentMethod}
            status={order.paymentStatus}
          />
        </h2>
        <p className="text-sm text-muted-foreground">
          Placed {dateTime.format(order.placedAt)} UTC.{" "}
          {ORDER_STATUS_INFO[order.status].description}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            <h3>What to do</h3>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {order.status === "CANCELLED" &&
            order.paymentStatus === "PAID" && (
              <p className="mb-3 text-sm text-destructive">
                This order is cancelled but its payment has
                not been refunded yet.
              </p>
            )}
          <OrderActions
            number={order.number}
            actions={actions}
            refundNote={
              paidByCard
                ? `The payment of ${formatPrice(order.totalCents)} is refunded to the customer's card.`
                : undefined
            }
          />
        </CardContent>
      </Card>

      <div className="grid gap-8 lg:grid-cols-2">
        <CustomerCard order={order} />
        <DeliveryCard order={order} />
      </div>

      <ItemsCard order={order} />

      <PaymentCard order={order} />

      <HistoryCard order={order} />
    </>
  )
}

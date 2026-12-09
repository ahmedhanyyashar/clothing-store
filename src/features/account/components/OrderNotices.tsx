import { ConfirmingPayment } from "@/features/payments/components/ConfirmingPayment"
import { PayNow } from "@/features/payments/components/PayNow"
import { isAwaitingCardPayment } from "@/features/payments/status"

/** What the shopper needs to know about a payment or a new order, when they arrive on its page. */
export function OrderNotices({
  order,
  paid,
  placed,
}: {
  order: {
    number: string
    paymentMethod: "CARD" | "CASH_ON_DELIVERY"
    paymentStatus:
      "PENDING" | "PAID" | "FAILED" | "REFUNDED"
    status: string
  }
  /** The `?paid` value of the address: the shopper has just come back from paying. */
  paid?: string
  /** The `?placed` value of the address: the shopper has just placed the order. */
  placed?: string
}) {
  const awaitingPayment = isAwaitingCardPayment(order)

  return (
    <>
      {paid === "1" && order.paymentStatus === "PAID" && (
        <div
          role="status"
          className="rounded-lg border border-border bg-accent p-4"
        >
          <p className="font-semibold">
            Payment received. Thank you!
          </p>
          <p className="text-sm">
            We sent a confirmation to your email.
          </p>
        </div>
      )}
      {paid === "1" && awaitingPayment && (
        <ConfirmingPayment />
      )}

      {awaitingPayment && paid !== "1" && (
        <div className="space-y-3 rounded-lg border border-border bg-accent p-4">
          <div>
            <p className="font-semibold">
              This order is waiting for its payment.
            </p>
            <p className="text-sm">
              Your items are held for a short while. If the
              payment is not made, the order is cancelled
              and they go back on sale.
            </p>
          </div>
          <PayNow number={order.number} />
        </div>
      )}

      {placed === "1" &&
        order.paymentMethod === "CASH_ON_DELIVERY" && (
          <div
            role="status"
            className="rounded-lg border border-border bg-accent p-4"
          >
            <p className="font-semibold">
              Thank you, your order is placed.
            </p>
            <p className="text-sm">
              We sent a confirmation to your email. You pay
              in cash when it arrives.
            </p>
          </div>
        )}
    </>
  )
}

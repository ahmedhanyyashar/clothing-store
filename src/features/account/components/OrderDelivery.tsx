import { addressLines } from "@/features/address/validations"
import type { OrderDetails } from "@/features/orders/queries"
import {
  PAYMENT_METHOD_LABEL,
  paymentStatusLabel,
} from "@/features/payments/status"

/** Where an order goes and how it is paid for. */
export function OrderDelivery({
  order,
}: {
  order: OrderDetails
}) {
  return (
    <section
      aria-labelledby="delivery-heading"
      className="grid gap-6 sm:grid-cols-2"
    >
      <div>
        <h3 id="delivery-heading" className="font-semibold">
          Delivery address
        </h3>
        <address className="mt-2 text-sm not-italic">
          {addressLines({
            fullName: order.shipName,
            line1: order.shipLine1,
            line2: order.shipLine2,
            city: order.shipCity,
            region: order.shipRegion,
            postalCode: order.shipPostalCode,
            country: order.shipCountry,
          }).map((line) => (
            <div key={line}>{line}</div>
          ))}
          {order.shipPhone && <div>{order.shipPhone}</div>}
        </address>
        {order.shipNotes && (
          <p className="mt-2 text-sm text-muted-foreground">
            Note: {order.shipNotes}
          </p>
        )}
      </div>
      <div>
        <h3 className="font-semibold">Payment</h3>
        <p className="mt-2 text-sm">
          {PAYMENT_METHOD_LABEL[order.paymentMethod]}
          {" · "}
          {paymentStatusLabel(
            order.paymentMethod,
            order.paymentStatus
          )}
        </p>
      </div>
    </section>
  )
}

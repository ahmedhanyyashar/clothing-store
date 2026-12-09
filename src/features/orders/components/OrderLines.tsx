import Image from "next/image"
import Link from "next/link"

import { Card } from "@/components/ui/card"
import type { OrderDetails } from "@/features/orders/queries"
import { formatPrice } from "@/lib/format"

/** The items of an order and what they came to. */
export function OrderLines({
  order,
}: {
  order: OrderDetails
}) {
  return (
    <section aria-labelledby="items-heading">
      <h3 id="items-heading" className="font-semibold">
        Items
      </h3>
      <Card className="mt-3 gap-0 py-0">
        <ul className="divide-y divide-border">
          {order.items.map((item) => (
            <li key={item.id} className="flex gap-4 p-4">
              <div className="relative h-16 w-14 shrink-0 overflow-hidden rounded-md bg-muted">
                {item.imageUrl && (
                  <Image
                    src={item.imageUrl}
                    alt=""
                    fill
                    sizes="56px"
                    className="object-cover"
                  />
                )}
              </div>
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-medium">
                  {item.productId ? (
                    <Link
                      href={`/products/${item.productId}`}
                      className="hover:underline"
                    >
                      {item.name}
                    </Link>
                  ) : (
                    item.name
                  )}
                </p>
                <p className="text-muted-foreground">
                  Size {item.size} · Qty {item.quantity} ·{" "}
                  {formatPrice(item.unitPriceCents)} each
                </p>
              </div>
              <p className="text-sm font-medium">
                {formatPrice(
                  item.unitPriceCents * item.quantity
                )}
              </p>
            </li>
          ))}
        </ul>
      </Card>

      <dl className="mt-4 space-y-2 text-sm">
        <div className="flex justify-between">
          <dt className="text-muted-foreground">
            Subtotal
          </dt>
          <dd>{formatPrice(order.subtotalCents)}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted-foreground">
            Shipping
          </dt>
          <dd>
            {order.shippingCents === 0
              ? "Free"
              : formatPrice(order.shippingCents)}
          </dd>
        </div>
        <div className="flex justify-between border-t border-border pt-2 text-base font-semibold">
          <dt>Total</dt>
          <dd>{formatPrice(order.totalCents)}</dd>
        </div>
      </dl>
    </section>
  )
}

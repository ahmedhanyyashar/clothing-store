import Image from "next/image"

import { Card } from "@/components/ui/card"
import type { CartRow } from "@/features/cart/summary"
import { formatPrice } from "@/lib/format"

/** The lines that will be bought, as the shopper sees them. */
export function CheckoutItems({
  rows,
}: {
  rows: CartRow[]
}) {
  return (
    <section aria-labelledby="items-heading">
      <h2
        id="items-heading"
        className="text-lg font-semibold"
      >
        Items
      </h2>
      <Card className="mt-3 gap-0 py-0">
        <ul className="divide-y divide-border">
          {rows.map((row) => (
            <li key={row.key} className="flex gap-4 p-4">
              <div className="relative h-16 w-14 shrink-0 overflow-hidden rounded-md bg-muted">
                {row.product?.imageUrl && (
                  <Image
                    src={row.product.imageUrl}
                    alt=""
                    fill
                    sizes="56px"
                    className="object-cover"
                  />
                )}
              </div>
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-medium">
                  {row.product?.name}
                </p>
                <p className="text-muted-foreground">
                  Size {row.line.size} · Qty {row.quantity}
                </p>
                {row.status === "limited" && (
                  <p className="text-muted-foreground">
                    Only {row.quantity} left in this size.
                  </p>
                )}
              </div>
              <p className="text-sm font-medium">
                {formatPrice(row.totalCents)}
              </p>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  )
}

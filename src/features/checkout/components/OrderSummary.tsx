import Link from "next/link"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  FREE_SHIPPING_FROM_CENTS,
  type Totals,
} from "@/features/cart/pricing"
import type { PaymentMethod } from "@/generated/prisma/client"
import { formatPrice } from "@/lib/format"

const alert = "mt-4 text-sm text-destructive"

/** The totals, what is wrong with the order, and the button that places it. */
export function OrderSummary({
  itemCount,
  totals,
  blocked,
  problems,
  loadFailed,
  onRetry,
  error,
  canPlace,
  submitting,
  method,
  onPlace,
  hasAddress,
}: {
  itemCount: number
  totals: Totals
  /** Some lines in the cart cannot be bought. */
  blocked: boolean
  /** Lines the server refused, already named for the shopper. */
  problems: { key: string; text: string }[]
  loadFailed: boolean
  onRetry: () => void
  error: string | undefined
  canPlace: boolean
  submitting: boolean
  method: PaymentMethod
  onPlace: () => void
  hasAddress: boolean
}) {
  return (
    <aside
      aria-labelledby="summary-heading"
      className="h-fit"
    >
      <Card className="p-6">
        <h2
          id="summary-heading"
          className="text-lg font-semibold"
        >
          Order summary
        </h2>
        <dl className="mt-4 space-y-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Items</dt>
            <dd>{itemCount}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">
              Subtotal
            </dt>
            <dd>{formatPrice(totals.subtotalCents)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">
              Shipping
            </dt>
            <dd>
              {totals.shippingCents === 0
                ? "Free"
                : formatPrice(totals.shippingCents)}
            </dd>
          </div>
          <div className="flex justify-between border-t border-border pt-2 text-base font-semibold">
            <dt>Total</dt>
            <dd>{formatPrice(totals.totalCents)}</dd>
          </div>
        </dl>
        {totals.shippingCents > 0 && (
          <p className="mt-2 text-xs text-muted-foreground">
            Free shipping from{" "}
            {formatPrice(FREE_SHIPPING_FROM_CENTS)}. Prices
            include tax.
          </p>
        )}

        {blocked && (
          <p role="alert" className={alert}>
            Some items in your cart cannot be bought.{" "}
            <Link href={"/cart"} className="underline">
              Review your cart
            </Link>
            .
          </p>
        )}
        {problems.length > 0 && (
          <div
            role="alert"
            className={`${alert} space-y-1`}
          >
            <p>
              Your order was not placed, and nothing was
              charged:
            </p>
            <ul className="list-disc pl-5">
              {problems.map(({ key, text }) => (
                <li key={key}>{text}</li>
              ))}
            </ul>
          </div>
        )}
        {loadFailed && (
          <p role="alert" className={alert}>
            We could not load your cart.{" "}
            <button className="underline" onClick={onRetry}>
              Try again
            </button>
          </p>
        )}
        {error && (
          <p role="alert" className={alert}>
            {error}
          </p>
        )}

        <Button
          className="mt-6 w-full"
          size="lg"
          disabled={!canPlace}
          onClick={onPlace}
        >
          {submitting
            ? "Placing order…"
            : method === "CARD"
              ? "Pay by card"
              : "Place order"}
        </Button>
        <p className="mt-2 text-xs text-muted-foreground">
          By placing your order you accept the{" "}
          <Link href="/terms" className="underline">
            terms of sale
          </Link>{" "}
          and the{" "}
          <Link href="/privacy" className="underline">
            privacy policy
          </Link>
          .
        </p>
        {hasAddress || (
          <p className="mt-2 text-xs text-muted-foreground">
            Add a delivery address to place your order.
          </p>
        )}
      </Card>
    </aside>
  )
}

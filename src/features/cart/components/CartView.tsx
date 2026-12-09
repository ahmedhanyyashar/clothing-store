"use client"

import Link from "next/link"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  computeTotals,
  FREE_SHIPPING_FROM_CENTS,
} from "@/features/cart/pricing"
import { useCart } from "@/features/cart/use-cart"
import { EmptyState } from "@/features/catalog/components/EmptyState"
import { formatPrice } from "@/lib/format"

import { CartLines } from "./CartLines"

export function CartView() {
  const cart = useCart()

  // the cart is in the browser: until it is read, the page cannot say if it is empty
  if (!cart.ready) {
    return (
      <div
        aria-hidden="true"
        className="mt-8 h-28 animate-pulse rounded-lg bg-muted"
      />
    )
  }

  if (cart.rows.length === 0) {
    return (
      <EmptyState
        message="Your cart is empty."
        action={
          <Button asChild>
            <Link href="/shop">Continue shopping</Link>
          </Button>
        }
      />
    )
  }

  const totals = computeTotals(cart.subtotalCents)

  return (
    <div className="mt-8 grid gap-8 lg:grid-cols-3">
      <div className="lg:col-span-2">
        <CartLines cart={cart} />
      </div>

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
              <dt className="text-muted-foreground">
                Items
              </dt>
              <dd>{cart.itemCount}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">
                Subtotal
              </dt>
              <dd>{formatPrice(cart.subtotalCents)}</dd>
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
              {formatPrice(FREE_SHIPPING_FROM_CENTS)}.
            </p>
          )}
          <Button asChild size="lg" className="mt-6 w-full">
            <Link href="/checkout">Checkout</Link>
          </Button>
          <Button
            asChild
            variant="ghost"
            className="mt-2 w-full"
          >
            <Link href="/shop">Continue shopping</Link>
          </Button>
        </Card>
      </aside>
    </div>
  )
}

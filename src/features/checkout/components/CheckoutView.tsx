"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"

import { TrackView } from "@/components/analytics/TrackView"
import { Button } from "@/components/ui/button"
import type { SavedAddress } from "@/features/address/queries"
import { computeTotals } from "@/features/cart/pricing"
import { useCartStore } from "@/features/cart/store"
import { useCart } from "@/features/cart/use-cart"
import { EmptyState } from "@/features/catalog/components/EmptyState"
import { placeOrderAction } from "@/features/checkout/actions"
import type { LineProblem } from "@/features/orders/place"
import type { PaymentMethod } from "@/generated/prisma/client"
import { track } from "@/lib/analytics"
import { route } from "@/lib/route"

import { AddressChoice } from "./AddressChoice"
import { CheckoutItems } from "./CheckoutItems"
import { OrderSummary } from "./OrderSummary"
import { PaymentChoice } from "./PaymentChoice"

/** Review the cart, choose where it goes, and place the order (cash on delivery). */
export function CheckoutView({
  addresses,
}: {
  addresses: SavedAddress[]
}) {
  const router = useRouter()
  const cart = useCart()
  const [addressId, setAddressId] = useState(
    () =>
      addresses.find((a) => a.isDefault)?.id ??
      addresses[0]?.id
  )
  // One value per checkout screen: if the request is sent twice (a double
  // click, a retry after a dropped connection) the server returns one order.
  const [idempotencyKey] = useState(() =>
    crypto.randomUUID()
  )
  const [submitting, setSubmitting] = useState(false)
  const [placed, setPlaced] = useState<string>()
  const [method, setMethod] =
    useState<PaymentMethod>("CARD")
  const [error, setError] = useState<string>()
  const [problems, setProblems] = useState<LineProblem[]>(
    []
  )

  if (!cart.ready) return <Skeleton />

  if (placed) {
    return (
      <p role="status" className="mt-8">
        {method === "CARD"
          ? `Order ${placed} created. Taking you to the payment page…`
          : `Order ${placed} placed. Taking you to it…`}
      </p>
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

  const buying = cart.rows.filter(
    (row) => row.status === "ok" || row.status === "limited"
  )
  const blocked = cart.rows.filter(
    (row) =>
      row.status === "sold-out" || row.status === "missing"
  )
  const loading = cart.rows.some(
    (row) => row.status === "loading"
  )
  const totals = computeTotals(cart.subtotalCents)
  const canPlace =
    !submitting &&
    !loading &&
    !cart.failed &&
    blocked.length === 0 &&
    buying.length > 0 &&
    addressId !== undefined

  async function place() {
    if (!canPlace || addressId === undefined) return
    setSubmitting(true)
    setError(undefined)
    setProblems([])

    const result = await placeOrderAction({
      addressId,
      idempotencyKey,
      paymentMethod: method,
      // what the customer sees is what is ordered: a line cut to the stock
      // goes in at the lower quantity
      items: buying.map((row) => ({
        productId: row.line.productId,
        size: row.line.size,
        quantity: row.quantity,
      })),
    })

    if (result.ok) {
      track("order_placed", {
        payment_method: method,
        items: buying.length,
      })
      setPlaced(result.number)
      // the cart is emptied only once the order exists
      useCartStore.getState().clear()
      if (result.redirectUrl) {
        // pay on Stripe's page; the order page is where they come back to
        window.location.assign(result.redirectUrl)
      } else {
        router.push(
          route(
            `/account/orders/${result.number}${method === "CASH_ON_DELIVERY" ? "?placed=1" : ""}`
          )
        )
      }
      return
    }

    setSubmitting(false)
    if (result.problems) {
      setProblems(result.problems)
      // fetch the details again, so the lines show what is left now
      cart.retry()
    } else {
      setError(
        result.message ?? "Something went wrong. Try again."
      )
    }
  }

  const nameOf = (problem: LineProblem) =>
    cart.rows.find(
      (row) =>
        row.line.productId === problem.productId &&
        row.line.size === problem.size
    )?.product?.name ?? "An item"

  return (
    <div className="mt-8 grid gap-8 lg:grid-cols-3">
      <TrackView
        name="checkout_started"
        props={{ items: buying.length }}
      />
      <div className="space-y-8 lg:col-span-2">
        <AddressChoice
          addresses={addresses}
          addressId={addressId}
          onChange={setAddressId}
        />

        <PaymentChoice
          method={method}
          onChange={setMethod}
        />

        <CheckoutItems rows={buying} />
      </div>

      <OrderSummary
        itemCount={cart.itemCount}
        totals={totals}
        blocked={blocked.length > 0}
        problems={problems.map((problem) => ({
          key: `${problem.productId}|${problem.size}`,
          text: `${nameOf(problem)} (size ${problem.size}): ${
            problem.code === "insufficient"
              ? `only ${problem.available} left`
              : "no longer available"
          }`,
        }))}
        loadFailed={cart.failed}
        onRetry={cart.retry}
        error={error}
        canPlace={canPlace}
        submitting={submitting}
        method={method}
        onPlace={() => void place()}
        hasAddress={addresses.length > 0}
      />
    </div>
  )
}

function Skeleton() {
  return (
    <div
      aria-hidden="true"
      className="mt-8 h-40 animate-pulse rounded-lg bg-muted"
    />
  )
}

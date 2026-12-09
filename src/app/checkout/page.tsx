import type { Metadata } from "next"

import { Container } from "@/components/layout/Container"
import { listAddresses } from "@/features/address/queries"
import { requireUser } from "@/features/auth/session"
import { CheckoutView } from "@/features/checkout/components/CheckoutView"

export const metadata: Metadata = {
  title: "Checkout",
  robots: { index: false },
}

export default async function CheckoutPage() {
  const user = await requireUser("/checkout")
  const addresses = await listAddresses(user.id)

  return (
    <Container className="py-12">
      <h1 className="text-3xl font-semibold tracking-tight">
        Checkout
      </h1>
      <CheckoutView addresses={addresses} />
    </Container>
  )
}

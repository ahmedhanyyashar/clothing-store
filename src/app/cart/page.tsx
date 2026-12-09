import type { Metadata } from "next"

import { Container } from "@/components/layout/Container"
import { CartView } from "@/features/cart/components/CartView"

export const metadata: Metadata = {
  title: "Cart",
  robots: { index: false },
}

export default function CartPage() {
  return (
    <Container className="py-12">
      <h1 className="text-3xl font-semibold tracking-tight">
        Your cart
      </h1>
      <CartView />
    </Container>
  )
}

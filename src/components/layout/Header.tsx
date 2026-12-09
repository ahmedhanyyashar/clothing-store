import Link from "next/link"

import { Container } from "@/components/layout/Container"
import { ThemeToggle } from "@/components/layout/ThemeToggle"
import { UserMenu } from "@/components/layout/UserMenu"
import { CartButton } from "@/features/cart/components/CartButton"

export function Header() {
  return (
    <header className="border-b border-border">
      <Container className="flex h-16 items-center justify-between gap-2">
        <Link
          href="/"
          className="text-base font-semibold tracking-tight sm:text-lg"
        >
          Clothing Store
        </Link>
        <nav
          aria-label="Main"
          className="mr-auto ml-2 sm:ml-8"
        >
          <Link
            href="/shop"
            className="text-sm font-medium hover:underline"
          >
            Shop
          </Link>
        </nav>
        <div className="flex items-center gap-1 sm:gap-2">
          <UserMenu />
          <CartButton />
          <ThemeToggle />
        </div>
      </Container>
    </header>
  )
}

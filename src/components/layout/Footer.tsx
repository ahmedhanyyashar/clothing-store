import Link from "next/link"

import { Container } from "@/components/layout/Container"
import { CookieSettings } from "@/features/consent/components/CookieSettings"

export function Footer() {
  return (
    <footer className="border-t border-border py-8 text-sm text-muted-foreground">
      <Container className="flex flex-wrap items-center justify-between gap-4">
        <span>
          &copy; {new Date().getFullYear()} Clothing Store
        </span>
        <nav
          aria-label="Footer"
          className="flex flex-wrap gap-4"
        >
          <Link
            href="/about"
            className="underline underline-offset-4"
          >
            About
          </Link>
          <Link
            href="/contact"
            className="underline underline-offset-4"
          >
            Contact
          </Link>
          <Link
            href="/privacy"
            className="underline underline-offset-4"
          >
            Privacy
          </Link>
          <Link
            href="/terms"
            className="underline underline-offset-4"
          >
            Terms
          </Link>
          <Link
            href="/cookies"
            className="underline underline-offset-4"
          >
            Cookies
          </Link>
          <CookieSettings />
        </nav>
      </Container>
    </footer>
  )
}

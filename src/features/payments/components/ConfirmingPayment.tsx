"use client"

import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"

import { Button } from "@/components/ui/button"

const EVERY_MS = 2000
const TRIES = 15

/**
 * Shown when the shopper comes back from Stripe before the confirmation has
 * reached us. The page is the database's word, not the address's, so this just
 * asks for it again for a short while, and then says what to do if it is still
 * waiting.
 */
export function ConfirmingPayment() {
  const router = useRouter()
  const [waited, setWaited] = useState(false)

  useEffect(() => {
    let tries = 0
    const timer = setInterval(() => {
      tries += 1
      router.refresh()
      if (tries >= TRIES) {
        clearInterval(timer)
        setWaited(true)
      }
    }, EVERY_MS)
    return () => clearInterval(timer)
  }, [router])

  return (
    <div
      role="status"
      className="rounded-lg border border-border bg-accent p-4"
    >
      <p className="font-semibold">
        Confirming your payment…
      </p>
      {waited ? (
        <div className="mt-2 space-y-3 text-sm">
          <p>
            This is taking longer than usual. If you have
            paid, your card is charged once and the order is
            confirmed as soon as Stripe tells us. You can
            check again now or come back to this page later.
          </p>
          <Button
            variant="outline"
            onClick={() => router.refresh()}
          >
            Check again
          </Button>
        </div>
      ) : (
        <p className="text-sm">
          This usually takes a few seconds. This page
          updates by itself.
        </p>
      )}
    </div>
  )
}

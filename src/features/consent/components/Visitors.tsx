"use client"

import { usePathname } from "next/navigation"
import { useEffect } from "react"

import { useConsent } from "@/features/consent/consent"
import {
  analyticsEnabled,
  trackPageView,
} from "@/lib/analytics"

/** Sends a page view on each route change once analytics is allowed. */
export function Visitors() {
  const consent = useConsent()
  const pathname = usePathname()
  const allowed = analyticsEnabled && consent === "granted"

  useEffect(() => {
    if (allowed) trackPageView(pathname)
  }, [allowed, pathname])

  return null
}

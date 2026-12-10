"use client"

import { usePathname } from "next/navigation"
import { useEffect } from "react"

import { useConsent } from "@/features/consent/consent"
import {
  analyticsEnabled,
  startAnalytics,
  stopAnalytics,
  trackPageView,
} from "@/lib/analytics"

/**
 * Visitor analytics: loads only once the visitor has allowed analytics, and
 * sends a page view on each route change. Mount it before the page content so
 * it starts before the page's own events.
 */
export function Visitors() {
  const consent = useConsent()
  const pathname = usePathname()
  const allowed = analyticsEnabled && consent === "granted"

  useEffect(() => {
    if (!allowed) return
    startAnalytics()
    return stopAnalytics
  }, [allowed])

  useEffect(() => {
    if (allowed) trackPageView(pathname)
  }, [allowed, pathname])

  return null
}

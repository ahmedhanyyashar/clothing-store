import { render } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { setConsent } from "@/features/consent/consent"

import { Visitors } from "./Visitors"

const analytics = vi.hoisted(() => ({
  analyticsEnabled: true,
  startAnalytics: vi.fn(),
  stopAnalytics: vi.fn(),
  trackPageView: vi.fn(),
}))
vi.mock("@/lib/analytics", () => analytics)
vi.mock("next/navigation", () => ({
  usePathname: () => "/shop",
}))

afterEach(() => {
  vi.clearAllMocks()
  document.cookie = "consent=; Max-Age=0; Path=/"
})

describe("Visitors", () => {
  it("loads nothing before the visitor allows analytics", () => {
    render(<Visitors />)
    setConsent("denied")

    expect(analytics.startAnalytics).not.toHaveBeenCalled()
    expect(analytics.trackPageView).not.toHaveBeenCalled()
  })

  it("loads and sends the page view once analytics is allowed", () => {
    document.cookie = "consent=granted; Path=/"
    render(<Visitors />)

    expect(analytics.startAnalytics).toHaveBeenCalledTimes(
      1
    )
    expect(analytics.trackPageView).toHaveBeenCalledWith(
      "/shop"
    )
  })
})

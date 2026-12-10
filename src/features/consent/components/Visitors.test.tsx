import { render } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { setConsent } from "@/features/consent/consent"

import { Visitors } from "./Visitors"

const analytics = vi.hoisted(() => ({
  analyticsEnabled: true,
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
  it("sends no page view before the visitor allows analytics", () => {
    render(<Visitors />)
    setConsent("denied")

    expect(analytics.trackPageView).not.toHaveBeenCalled()
  })

  it("sends the page view once analytics is allowed", () => {
    document.cookie = "consent=granted; Path=/"
    render(<Visitors />)

    expect(analytics.trackPageView).toHaveBeenCalledWith(
      "/shop"
    )
  })
})

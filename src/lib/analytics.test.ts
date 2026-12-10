// @vitest-environment jsdom
import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"

const posthog = vi.hoisted(() => ({
  init: vi.fn(),
  register: vi.fn(),
  capture: vi.fn(),
  opt_out_capturing: vi.fn(),
}))
vi.mock("posthog-js", () => ({ default: posthog }))

const env = vi.hoisted(
  () => ({}) as Record<string, string | undefined>
)
vi.mock("@/env", () => ({ env }))

async function load() {
  vi.resetModules()
  return import("./analytics")
}

const loaded = () =>
  vi.waitFor(() => expect(posthog.init).toHaveBeenCalled())

beforeEach(() => {
  vi.clearAllMocks()
  for (const key of Object.keys(env)) delete env[key]
})

describe("analytics", () => {
  it("does nothing without a key", async () => {
    const analytics = await load()
    analytics.startAnalytics()
    analytics.track("checkout_started", { items: 2 })
    await Promise.resolve()

    expect(analytics.analyticsEnabled).toBe(false)
    expect(posthog.init).not.toHaveBeenCalled()
    expect(posthog.capture).not.toHaveBeenCalled()
  })

  it("sends nothing before it is started", async () => {
    env.NEXT_PUBLIC_POSTHOG_KEY = "phc_test"
    const analytics = await load()
    analytics.track("checkout_started", { items: 2 })

    expect(posthog.init).not.toHaveBeenCalled()
    expect(posthog.capture).not.toHaveBeenCalled()
  })

  it("keeps nothing in the browser, and sends events with the product property", async () => {
    env.NEXT_PUBLIC_POSTHOG_KEY = "phc_test"
    env.NEXT_PUBLIC_POSTHOG_HOST = "http://localhost:4010"
    const analytics = await load()
    analytics.startAnalytics()
    // held while it loads, sent in order once ready
    analytics.track("product_viewed", {
      category: "MEN",
      type: "SHIRT",
    })
    await loaded()
    analytics.track("cart_item_added", {
      size: "M",
      quantity: 1,
    })

    const [key, options] = posthog.init.mock.calls[0]
    expect(key).toBe("phc_test")
    expect(options).toMatchObject({
      api_host: "http://localhost:4010",
      cookieless_mode: "always",
      autocapture: false,
      disable_session_recording: true,
    })
    expect(posthog.register).toHaveBeenCalledWith({
      product: "clothing-store",
    })
    expect(posthog.capture.mock.calls).toEqual([
      [
        "product_viewed",
        { category: "MEN", type: "SHIRT" },
      ],
      ["cart_item_added", { size: "M", quantity: 1 }],
    ])
  })

  it("masks everything when replay is on", async () => {
    env.NEXT_PUBLIC_POSTHOG_KEY = "phc_test"
    env.NEXT_PUBLIC_POSTHOG_REPLAY = "1"
    const analytics = await load()
    analytics.startAnalytics()
    await loaded()

    expect(posthog.init.mock.calls[0][1]).toMatchObject({
      disable_session_recording: false,
      session_recording: {
        maskAllInputs: true,
        maskTextSelector: "*",
      },
    })
  })
})

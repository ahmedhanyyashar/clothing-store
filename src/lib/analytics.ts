import { env } from "@/env"

import { DEFAULT_POSTHOG_HOST } from "./csp"

/** The funnel, in order. Every name is `object_action`; props hold no personal data. */
export type AnalyticsEvents = {
  product_list_viewed: { results: number }
  product_viewed: { category: string; type: string }
  cart_item_added: { size: string; quantity: number }
  checkout_started: { items: number }
  assistant_message_sent: Record<string, never>
  order_placed: { payment_method: string; items: number }
}

type Client = (typeof import("posthog-js"))["default"]

const PRODUCT = "clothing-store"
const HOST =
  env.NEXT_PUBLIC_POSTHOG_HOST ?? DEFAULT_POSTHOG_HOST

let client: Client | undefined
let starting = false
let queue: Array<[string, Record<string, unknown>]> = []

/** Whether this build has a key. Without one, nothing below does anything. */
export const analyticsEnabled = Boolean(
  env.NEXT_PUBLIC_POSTHOG_KEY
)

/**
 * Loads PostHog. Call it only once the visitor has allowed analytics. Events
 * sent while it loads are held and sent when it is ready.
 */
export function startAnalytics() {
  const key = env.NEXT_PUBLIC_POSTHOG_KEY
  if (!key || starting) return
  starting = true
  void import("posthog-js").then(({ default: posthog }) => {
    posthog.init(key, {
      api_host: HOST,
      // no cookie and no localStorage: the visitor id is derived on the server
      cookieless_mode: "always",
      autocapture: false,
      capture_pageview: false,
      capture_pageleave: false,
      disable_surveys: true,
      advanced_disable_flags: true,
      ip: false,
      person_profiles: "identified_only",
      disable_session_recording:
        env.NEXT_PUBLIC_POSTHOG_REPLAY !== "1",
      session_recording: {
        maskAllInputs: true,
        maskTextSelector: "*",
      },
    })
    posthog.register({ product: PRODUCT })
    client = posthog
    for (const [name, props] of queue)
      posthog.capture(name, props)
    queue = []
  })
}

/** Stops sending and forgets what was held. */
export function stopAnalytics() {
  client?.opt_out_capturing()
  client = undefined
  starting = false
  queue = []
}

function send(
  name: string,
  props: Record<string, unknown>
) {
  if (!analyticsEnabled) return
  if (client) client.capture(name, props)
  // held only while PostHog is loading after consent; before that, dropped
  else if (starting) queue.push([name, props])
}

/** Records one step of the visitor's journey. A no-op without a key or before consent. */
export function track<K extends keyof AnalyticsEvents>(
  name: K,
  props: AnalyticsEvents[K]
) {
  send(name, props)
}

/** A page view for a route. The address is the path only, never the query. */
export function trackPageView(pathname: string) {
  send("$pageview", {
    $current_url: `${window.location.origin}${pathname}`,
  })
}

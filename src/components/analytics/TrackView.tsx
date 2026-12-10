"use client"

import { useEffect } from "react"

import {
  track,
  type AnalyticsEvents,
} from "@/lib/analytics"

/** Records one event when a server-rendered page is shown. */
export function TrackView<K extends keyof AnalyticsEvents>({
  name,
  props,
}: {
  name: K
  props: AnalyticsEvents[K]
}) {
  const key = JSON.stringify(props)
  useEffect(() => {
    track(name, JSON.parse(key) as AnalyticsEvents[K])
  }, [name, key])
  return null
}

"use client"

import { useSyncExternalStore } from "react"

import {
  announceConsent,
  CONSENT_COOKIE as COOKIE,
  readConsent,
  subscribeConsent,
  type Consent,
} from "@/lib/consent-state"

export { readConsent, type Consent }

/** Remembers the visitor's choice for a year, in a cookie of our own. */
export function setConsent(choice: Consent) {
  document.cookie = `${COOKIE}=${choice}; Max-Age=31536000; Path=/; SameSite=Lax`
  announceConsent()
}

/**
 * Forgets the choice so the banner asks again. Anything analytics left behind
 * is removed, and the page reloads so a running analytics script stops.
 */
export function resetConsent() {
  const was = readConsent()
  document.cookie = `${COOKIE}=; Max-Age=0; Path=/`
  if (was === "granted") {
    for (const part of document.cookie.split("; ")) {
      const name = part.split("=")[0]
      if (name === "_ga" || name.startsWith("_ga_"))
        document.cookie = `${name}=; Max-Age=0; Path=/`
    }
    window.location.reload()
    return
  }
  announceConsent()
}

/** The visitor's choice: undefined until the page has loaded, then granted, denied or null (not asked). */
export function useConsent(): Consent | null | undefined {
  return useSyncExternalStore(
    subscribeConsent,
    readConsent,
    () => undefined
  )
}

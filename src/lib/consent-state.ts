export type Consent = "granted" | "denied"

export const CONSENT_COOKIE = "consent"
const EVENT = "consent-change"

/** The visitor's stored choice, or null when not asked. Browser only. */
export function readConsent(): Consent | null {
  const match = document.cookie.match(
    new RegExp(`(?:^|; )${CONSENT_COOKIE}=(granted|denied)`)
  )
  return (match?.[1] as Consent | undefined) ?? null
}

/** Tells every subscriber the choice may have changed. */
export function announceConsent() {
  window.dispatchEvent(new Event(EVENT))
}

/** Calls `onChange` whenever the choice changes; returns the way to stop. */
export function subscribeConsent(onChange: () => void) {
  window.addEventListener(EVENT, onChange)
  return () => window.removeEventListener(EVENT, onChange)
}

/** Where visitor analytics goes when no host is set (the EU region). */
export const DEFAULT_POSTHOG_HOST =
  "https://eu.i.posthog.com"

/** The addresses visitor analytics talks to: its host and, for the cloud regions, its assets host. */
export function posthogOrigins(
  host = DEFAULT_POSTHOG_HOST
) {
  const origin = new URL(host).origin
  const cloud = origin.match(
    /^https:\/\/(us|eu)(\.i\.posthog\.com)$/
  )
  return cloud
    ? [origin, `https://${cloud[1]}-assets${cloud[2]}`]
    : [origin]
}

/**
 * The Content-Security-Policy for one response. Scripts run only if they carry
 * this response's nonce (or were added by one that does), so an injected
 * <script> or inline handler is refused even if some input is ever printed
 * unescaped. Styles allow inline because the framework writes style tags.
 */
export function buildCsp({
  nonce,
  dev = false,
  photoOrigin,
  uploadOrigin,
  analytics = false,
  visitorOrigins = [],
}: {
  nonce: string
  dev?: boolean
  /** Where product photos are served from, if not this site. */
  photoOrigin?: string
  /** Where the browser posts a photo to be stored (the bucket itself). */
  uploadOrigin?: string
  /** Whether the Google Analytics addresses are allowed. */
  analytics?: boolean
  /** The visitor analytics addresses, when it has a key. */
  visitorOrigins?: string[]
}) {
  const ga = analytics
    ? [
        "https://www.googletagmanager.com",
        "https://*.google-analytics.com",
        "https://*.analytics.google.com",
      ]
    : []
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": [
      "'self'",
      `'nonce-${nonce}'`,
      "'strict-dynamic'",
      // React's development tools use eval; production does not
      ...(dev ? ["'unsafe-eval'"] : []),
    ],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": [
      "'self'",
      "data:",
      "blob:",
      ...(photoOrigin ? [photoOrigin] : []),
      ...ga,
    ],
    "font-src": ["'self'"],
    // photo uploads go straight to the bucket
    "connect-src": [
      "'self'",
      ...(uploadOrigin ? [uploadOrigin] : []),
      ...ga,
      ...visitorOrigins,
      ...(dev ? ["ws:", "http://localhost:*"] : []),
    ],
    "form-action": [
      "'self'",
      "https://checkout.stripe.com",
      "https://accounts.google.com",
    ],
    "frame-ancestors": ["'none'"],
    "base-uri": ["'self'"],
    "object-src": ["'none'"],
  }
  return Object.entries(directives)
    .map(([name, values]) => `${name} ${values.join(" ")}`)
    .join("; ")
}

type AuthEnv = {
  GOOGLE_CLIENT_ID?: string
  GOOGLE_CLIENT_SECRET?: string
  SMTP_URL?: string
}

/**
 * Which optional parts of sign-in are configured. Decided on the server and
 * passed to the pages, so the browser never reads a build-time value.
 */
export function authFeatures(env: AuthEnv) {
  return {
    // Google needs both values
    google: Boolean(
      env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
    ),
    // an address can be confirmed only when mail can be sent
    mail: Boolean(env.SMTP_URL),
  }
}

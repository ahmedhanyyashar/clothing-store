const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS

/** How long a session may live from the moment it was made, by role. */
export const SESSION_MAX_AGE_MS = {
  shopper: 30 * DAY_MS,
  admin: 12 * HOUR_MS,
}

/** A session not used for this long is refused. */
export const SESSION_IDLE_MS = 7 * DAY_MS

/**
 * Why a session must be refused, or null when it may be used. The library has
 * no absolute lifetime, so this is the one place the limits are applied:
 * 30 days for shoppers, 12 hours for admins, 7 days unused.
 */
export function sessionRefusal(
  session: { createdAt: Date; updatedAt: Date },
  role: string | null | undefined,
  now: Date = new Date()
): "too old" | "unused" | null {
  const limit =
    role === "ADMIN"
      ? SESSION_MAX_AGE_MS.admin
      : SESSION_MAX_AGE_MS.shopper
  if (now.getTime() - session.createdAt.getTime() > limit)
    return "too old"
  if (
    now.getTime() - session.updatedAt.getTime() >
    SESSION_IDLE_MS
  )
    return "unused"
  return null
}

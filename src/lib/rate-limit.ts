import { prisma } from "@/lib/db/client"
import { logger } from "@/lib/logger"

/**
 * Counts one request against `key` in a fixed window kept in the shared
 * `rate_limit` table, so the limit holds across server instances. The window
 * starts at the first request and restarts once it has passed. `scope` keeps
 * the counters of different features apart. Returns false when the limit is
 * already used up.
 */
export async function takeRequest(
  scope: string,
  key: string,
  limit: number,
  windowMs: number
) {
  const now = BigInt(Date.now())
  const windowStart = now - BigInt(windowMs)
  const id = `${scope}:${key}`

  const [row] = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO rate_limit (id, key, count, "lastRequest")
    VALUES (${id}, ${id}, 1, ${now})
    ON CONFLICT (key) DO UPDATE SET
      count = CASE
        WHEN rate_limit."lastRequest" < ${windowStart} THEN 1
        ELSE rate_limit.count + 1
      END,
      "lastRequest" = CASE
        WHEN rate_limit."lastRequest" < ${windowStart} THEN ${now}
        ELSE rate_limit."lastRequest"
      END
    RETURNING count
  `
  const allowed = row!.count <= limit
  // the key can be an address or a user id, so only the scope is logged
  if (!allowed) logger.warn("rate limit hit", { scope })
  return allowed
}

/**
 * The address a request came from. CloudFront is the only way to the server
 * and appends the viewer's address to `x-forwarded-for`, after whatever the
 * viewer sent. The entries before the last one are the client's own words, so
 * only the last one is trusted. Without a proxy (local runs) the header is
 * usually absent or holds one entry.
 */
export function clientAddress(headers: Headers) {
  const entries = headers
    .get("x-forwarded-for")
    ?.split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
  return entries?.at(-1) || "unknown"
}

/** Header the auth library reads the address from; set by the auth route, never by the client. */
export const CLIENT_ADDRESS_HEADER = "x-client-address"

import { logger } from "@/lib/logger"
import { problemResponse } from "@/lib/problem"

/**
 * The auth library answers a request over its rate limit with 429. That is
 * logged, and answered as a problem document that keeps its Retry-After.
 */
export async function answer(
  handle: (request: Request) => Promise<Response>,
  request: Request
) {
  const response = await handle(request)
  if (response.status !== 429) return response
  logger.warn("rate limit hit", { scope: "auth" })
  const retryAfter = response.headers.get("retry-after")
  return problemResponse(
    429,
    "Too many attempts. Please wait a moment.",
    retryAfter ? { "retry-after": retryAfter } : undefined
  )
}

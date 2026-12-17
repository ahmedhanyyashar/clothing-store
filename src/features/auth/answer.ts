import { logger } from "@/lib/logger"
import { problemResponse } from "@/lib/problem"
import {
  CLIENT_ADDRESS_HEADER,
  clientAddress,
} from "@/lib/rate-limit"

/**
 * The auth library answers a request over its rate limit with 429. That is
 * logged, and answered as a problem document that keeps its Retry-After.
 */
export async function answer(
  handle: (request: Request) => Promise<Response>,
  request: Request
) {
  // the library reads the address from this header; set it here from the
  // trusted proxy hop, replacing anything the client sent under that name
  const headers = new Headers(request.headers)
  const address = clientAddress(headers)
  if (address === "unknown")
    headers.delete(CLIENT_ADDRESS_HEADER)
  else headers.set(CLIENT_ADDRESS_HEADER, address)
  // a plain Request from the parts: copying the framework's request object
  // by `new Request(request, ...)` throws on its private state
  const hasBody = request.body !== null
  const response = await handle(
    new Request(request.url, {
      method: request.method,
      headers,
      body: hasBody ? request.body : undefined,
      ...(hasBody ? { duplex: "half" } : {}),
    })
  )
  if (response.status !== 429) return response
  logger.warn("rate limit hit", { scope: "auth" })
  const retryAfter = response.headers.get("retry-after")
  return problemResponse(
    429,
    "Too many attempts. Please wait a moment.",
    retryAfter ? { "retry-after": retryAfter } : undefined
  )
}

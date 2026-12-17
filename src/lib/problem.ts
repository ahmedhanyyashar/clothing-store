const TITLES: Record<number, string> = {
  400: "Bad Request",
  401: "Unauthorized",
  404: "Not Found",
  429: "Too Many Requests",
  500: "Internal Server Error",
  503: "Service Unavailable",
}

/**
 * The one way a route handler answers with an error: a problem document
 * (RFC 9457, `application/problem+json`). `detail` is text a person may read;
 * `headers` carries things like Retry-After. Server actions do not use it; they
 * return their own typed `{ ok: false, message }`.
 */
export function problemResponse(
  status: number,
  detail?: string,
  headers?: HeadersInit
) {
  const response = Response.json(
    {
      type: "about:blank",
      title: TITLES[status] ?? "Error",
      status,
      ...(detail ? { detail } : {}),
    },
    { status, headers }
  )
  response.headers.set(
    "content-type",
    "application/problem+json"
  )
  return response
}

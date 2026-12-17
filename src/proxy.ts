import { getSessionCookie } from "better-auth/cookies"
import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

import { env } from "@/env"
import { buildCsp, posthogOrigins } from "@/lib/csp"
import { publicBase } from "@/lib/storage/public-base"

const protectedRoutes = ["/account", "/checkout", "/admin"]
const authRoutes = ["/sign-in", "/sign-up"]

const photoOrigin = new URL(
  publicBase({
    bucket: env.S3_BUCKET,
    region: env.S3_REGION,
    endpoint: env.S3_ENDPOINT_URL,
    publicUrl: env.S3_PUBLIC_URL,
  })
).origin

// The bucket the browser posts photos to: the stand-in server locally, otherwise
// the bucket's own address. Photos are shown from somewhere else (a CDN, when
// S3_PUBLIC_URL is set), so the two origins are not always the same.
const uploadOrigin = env.S3_ENDPOINT_URL
  ? new URL(env.S3_ENDPOINT_URL).origin
  : `https://${env.S3_BUCKET}.s3.${env.S3_REGION}.amazonaws.com`

// Gives every page its own Content-Security-Policy, and sends signed-out
// visitors away from the private areas. The redirect only checks that a session
// cookie exists, to save a round trip; it does not prove the session is valid,
// so pages and actions still call requireUser().
export function proxy(request: NextRequest) {
  if (foreignAction(request)) {
    return new NextResponse("Forbidden", { status: 403 })
  }

  const { pathname, search } = request.nextUrl
  const hasSession = Boolean(getSessionCookie(request))

  if (!hasSession && matches(protectedRoutes, pathname)) {
    const signIn = new URL("/sign-in", request.url)
    signIn.searchParams.set("redirect", pathname + search)
    return NextResponse.redirect(signIn)
  }

  if (hasSession && matches(authRoutes, pathname)) {
    return NextResponse.redirect(new URL("/", request.url))
  }

  // a fresh nonce for each response; the page reads it back from x-nonce
  const nonce = btoa(crypto.randomUUID())
  const csp = buildCsp({
    nonce,
    dev: process.env.NODE_ENV === "development",
    photoOrigin,
    uploadOrigin,
    analytics: Boolean(env.NEXT_PUBLIC_GA_ID),
    visitorOrigins: env.NEXT_PUBLIC_POSTHOG_KEY
      ? posthogOrigins(env.NEXT_PUBLIC_POSTHOG_HOST)
      : [],
  })
  const headers = new Headers(request.headers)
  headers.set("x-nonce", nonce)
  headers.set("Content-Security-Policy", csp)
  const response = NextResponse.next({
    request: { headers },
  })
  response.headers.set("Content-Security-Policy", csp)
  return response
}

// A server action posted from another origin is refused here, before the
// framework sees it: its own origin check answers 500 with an error digest.
// The comparison is the framework's: the origin's host against the first
// x-forwarded-host entry, or the host header.
function foreignAction(request: NextRequest) {
  if (!request.headers.has("next-action")) return false
  const origin = request.headers.get("origin")
  if (!origin) return false
  let originHost = "null"
  try {
    if (origin !== "null") originHost = new URL(origin).host
  } catch {
    return true
  }
  const host =
    request.headers
      .get("x-forwarded-host")
      ?.split(",")[0]
      ?.trim() || request.headers.get("host")
  return originHost !== host
}

function matches(routes: string[], pathname: string) {
  return routes.some(
    (route) =>
      pathname === route || pathname.startsWith(`${route}/`)
  )
}

export const config = {
  // every page; not the API, the framework's files or images
  matcher: [
    {
      source:
        "/((?!api/|_next/static|_next/image|favicon.ico).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
      ],
    },
  ],
}

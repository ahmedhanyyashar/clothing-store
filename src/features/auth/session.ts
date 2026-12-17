import { headers } from "next/headers"
import { notFound, redirect } from "next/navigation"
import { cache } from "react"

import { auth } from "@/features/auth/auth"
import { sessionRefusal } from "@/features/auth/session-limits"
import type { Role } from "@/generated/prisma/enums"
import { prisma } from "@/lib/db/client"
import { logger } from "@/lib/logger"

/**
 * The current session, or null when signed out or when the session is past its
 * limits (30 days for shoppers, 12 hours for admins, 7 days unused). Cached per
 * request, so any number of server components can ask without repeating the
 * lookup.
 */
export const getSession = cache(async () => {
  const session = await auth.api.getSession({
    headers: await headers(),
  })
  if (!session) return null
  const refusal = sessionRefusal(
    session.session,
    session.user.role
  )
  if (!refusal) return session
  await prisma.session
    .deleteMany({ where: { id: session.session.id } })
    .catch(() => undefined)
  return null
})

/**
 * The signed-in user. Signed-out visitors are sent to sign in and brought back
 * to `returnTo` afterwards. This is the real access check: the proxy only saves
 * a round trip, so every protected page and action calls this itself.
 */
export async function requireUser(returnTo: string) {
  const session = await getSession()
  if (!session) {
    redirect(
      `/sign-in?redirect=${encodeURIComponent(returnTo)}`
    )
  }
  return session.user
}

/**
 * The signed-in user, who must also hold `role`. Anyone else gets a 404, so
 * the existence of role-only areas is not revealed.
 */
export async function requireRole(
  role: Role,
  returnTo: string
) {
  const user = await requireUser(returnTo)
  if (user.role !== role) {
    logger.warn("permission denied", { role })
    notFound()
  }
  return user
}

/**
 * Whether the user signs in with a password. Someone who only uses Google has
 * none, so password screens do not apply to them.
 */
export async function hasPassword(userId: string) {
  const count = await prisma.account.count({
    where: { userId, providerId: "credential" },
  })
  return count > 0
}

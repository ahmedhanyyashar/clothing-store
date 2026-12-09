import { prisma } from "@/lib/db/client"

const DAY_MS = 24 * 60 * 60 * 1000

/** How long an account that never verified its address is kept. */
export const UNVERIFIED_KEPT_MS = 7 * DAY_MS

/** A saved assistant conversation nobody has added to for this long is deleted. */
export const CONVERSATIONS_KEPT_MS = 90 * DAY_MS

/** A rate-limit window is never longer than a day, so older rows count for nothing. */
export const RATE_LIMIT_KEPT_MS = DAY_MS

/**
 * Removes what has no use any more: rate-limit rows past their window,
 * sessions and verification links that expired, and accounts that never
 * verified their address (they cannot sign in, so they hold no orders), and
 * assistant conversations nobody has added to for 90 days.
 */
export async function deleteStaleRows(now = new Date()) {
  const [
    rateLimits,
    sessions,
    verifications,
    accounts,
    conversations,
  ] = await prisma.$transaction([
    prisma.rateLimit.deleteMany({
      where: {
        lastRequest: {
          lt: BigInt(now.getTime() - RATE_LIMIT_KEPT_MS),
        },
      },
    }),
    prisma.session.deleteMany({
      where: { expiresAt: { lt: now } },
    }),
    prisma.verification.deleteMany({
      where: { expiresAt: { lt: now } },
    }),
    prisma.user.deleteMany({
      where: {
        emailVerified: false,
        createdAt: {
          lt: new Date(now.getTime() - UNVERIFIED_KEPT_MS),
        },
        orders: { none: {} },
      },
    }),
    prisma.conversation.deleteMany({
      where: {
        updatedAt: {
          lt: new Date(
            now.getTime() - CONVERSATIONS_KEPT_MS
          ),
        },
      },
    }),
  ])
  return {
    rateLimits: rateLimits.count,
    sessions: sessions.count,
    verifications: verifications.count,
    accounts: accounts.count,
    conversations: conversations.count,
  }
}

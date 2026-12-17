import { logger } from "@/lib/logger"

/**
 * Logs a refused email sign-in (wrong password, unknown address, unverified
 * address). The alarm counts these lines, so nothing about the person is
 * logged. `returned` is what the auth endpoint gave back: an Error on refusal.
 */
export function logFailedSignIn(
  path: string | undefined,
  returned: unknown
) {
  if (
    path === "/sign-in/email" &&
    returned instanceof Error
  )
    logger.warn("sign-in failed")
}

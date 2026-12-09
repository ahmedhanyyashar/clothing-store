// The scheduled upkeep, run by `node maintenance.mjs` in the app image (see
// scripts/bundle-seed.mjs) and by hand with `pnpm maintenance`. Every step runs
// even when an earlier one fails, each logs its result as one JSON line, and
// the exit code is 1 if any step failed, so the failure alert fires.
import { reconcilePendingCardOrders } from "@/features/payments/reconcile"
import { prisma } from "@/lib/db/client"
import { deleteStaleRows } from "@/lib/db/housekeeping"
import { retryFailedEmails } from "@/lib/email/mailer"
import { logger } from "@/lib/logger"
import { SWEEP_AFTER_MS } from "@/lib/storage/rules"
import { sweepUnusedPhotos } from "@/lib/storage/sweep"

const steps: [string, () => Promise<unknown>][] = [
  [
    "settle card orders",
    () => reconcilePendingCardOrders(),
  ],
  ["retry emails", () => retryFailedEmails()],
  [
    "sweep photos",
    () =>
      sweepUnusedPhotos({
        before: new Date(Date.now() - SWEEP_AFTER_MS),
      }),
  ],
  ["delete stale rows", () => deleteStaleRows()],
]

async function main() {
  let failed = 0
  for (const [name, run] of steps) {
    try {
      const result = await run()
      logger.info(`maintenance: ${name}`, result)
    } catch (error) {
      failed += 1
      logger.error(
        `maintenance step failed: ${name}`,
        error
      )
    }
  }
  process.exitCode = failed ? 1 : 0
}

void main().finally(() => prisma.$disconnect())

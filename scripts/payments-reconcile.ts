// pnpm payments:reconcile
//
// Run by an operator (or on a schedule), against the database in DATABASE_URL.
// Settles card orders whose payment events never arrived: one whose payment
// page was paid or has expired is confirmed or cancelled, and one that never
// got a payment page is released after its payment window.
import { reconcilePendingCardOrders } from "@/features/payments/reconcile"
import { prisma } from "@/lib/db/client"

reconcilePendingCardOrders()
  .then(({ checked, settled }) =>
    console.log(
      `Settled ${settled} of ${checked} waiting card orders.`
    )
  )
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())

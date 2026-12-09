import { prisma } from "@/lib/db/client"

import { ACTIVE_STATUSES } from "./status"

/** Whether the user has an order that still has to be delivered. */
export async function hasActiveOrders(userId: string) {
  const count = await prisma.order.count({
    where: { userId, status: { in: [...ACTIVE_STATUSES] } },
  })
  return count > 0
}

import { listAddresses } from "@/features/address/queries"
import { listOrdersWithDetails } from "@/features/orders/queries"

/** Everything the shop keeps about one user, as plain data. */
export async function exportAccountData(user: {
  id: string
  name: string
  email: string
}) {
  const [addresses, orders] = await Promise.all([
    listAddresses(user.id),
    listOrdersWithDetails(user.id),
  ])
  return {
    exportedAt: new Date().toISOString(),
    profile: { name: user.name, email: user.email },
    addresses,
    orders,
  }
}

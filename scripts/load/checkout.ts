// pnpm tsx --env-file-if-exists=.env scripts/load/checkout.ts [orders] [at once]
//
// What checkout costs the server when buyers arrive together: places cash
// orders for the seeded customers, a few at a time, through `placeOrder` (the
// stock-taking transaction), and prints how long each took. Checkout itself is
// a server action behind sign-in, so it is driven here, below the page, rather
// than by k6. Run it against a copy of the stack with the sample data loaded,
// never against a shop with real orders being placed; it adds orders and takes
// stock.
import { placeOrder } from "@/features/orders/place"
import { prisma } from "@/lib/db/client"

const orders = Number(process.argv[2] ?? 200)
const atOnce = Number(process.argv[3] ?? 10)

function percentile(sorted: number[], p: number) {
  return sorted[
    Math.min(
      sorted.length - 1,
      Math.floor((p / 100) * sorted.length)
    )
  ]
}

async function main() {
  const customers = await prisma.user.findMany({
    where: {
      email: { endsWith: "@clothing-store.example" },
      role: "USER",
      addresses: { some: {} },
    },
    select: {
      id: true,
      addresses: { select: { id: true }, take: 1 },
    },
  })
  const sizes = await prisma.productSize.findMany({
    where: { stock: { gte: 1 } },
    select: { productId: true, label: true },
  })
  if (customers.length === 0 || sizes.length === 0)
    throw new Error("load the sample data first")

  const times: number[] = []
  let refused = 0
  let next = 0
  const started = performance.now()

  async function worker() {
    while (next < orders) {
      const n = next++
      const customer = customers[n % customers.length]
      const line = sizes[(n * 7) % sizes.length]
      const t0 = performance.now()
      const result = await placeOrder({
        userId: customer.id,
        addressId: customer.addresses[0].id,
        idempotencyKey: crypto.randomUUID(),
        items: [
          {
            productId: line.productId,
            size: line.label,
            quantity: 1,
          },
        ],
      })
      times.push(performance.now() - t0)
      if (!result.ok) refused++
    }
  }
  await Promise.all(Array.from({ length: atOnce }, worker))

  const seconds = (performance.now() - started) / 1000
  times.sort((a, b) => a - b)
  console.warn(
    JSON.stringify({
      orders,
      atOnce,
      refused,
      seconds: Number(seconds.toFixed(1)),
      ordersPerSecond: Number(
        (orders / seconds).toFixed(1)
      ),
      p50Ms: Math.round(percentile(times, 50)),
      p95Ms: Math.round(percentile(times, 95)),
      maxMs: Math.round(times[times.length - 1]),
    })
  )
}

main()
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())

import { beforeAll, describe, expect, it } from "vitest"

import { placeOrder } from "@/features/orders/place"
import { listOrders } from "@/features/orders/queries"
import {
  createProduct,
  createSavedAddress,
  createUser,
} from "@/test/factories"
import { resetDb } from "@/test/reset-db"

import { listProducts } from "./queries"

// A list must render in under a second; the database share gets half of it.
const BUDGET_MS = 500
const PRODUCTS = 300
const ORDERS = 100

let userId: string

async function timed(run: () => Promise<unknown>) {
  const start = performance.now()
  await run()
  return performance.now() - start
}

describe("list speed at the expected data size", () => {
  beforeAll(async () => {
    await resetDb()
    const user = await createUser()
    userId = user.id
    const address = await createSavedAddress(user.id)
    const products = []
    for (let i = 0; i < PRODUCTS; i++)
      products.push(await createProduct())
    for (let i = 0; i < ORDERS; i++) {
      const placed = await placeOrder({
        userId,
        addressId: address.id,
        idempotencyKey: crypto.randomUUID(),
        items: [
          {
            productId: products[i % PRODUCTS].id,
            size: "M",
            quantity: 1,
          },
        ],
      })
      if (!placed.ok) throw new Error("not placed")
    }
  }, 120_000)

  it("lists a page of products within the budget", async () => {
    const ms = await timed(() =>
      listProducts({
        categories: [],
        types: [],
        q: "",
        sort: "newest",
        page: 1,
      })
    )

    expect(ms).toBeLessThan(BUDGET_MS)
  })

  it("lists a shopper's orders within the budget", async () => {
    let rows: unknown[] = []
    const ms = await timed(async () => {
      rows = await listOrders(userId)
    })

    expect(rows).toHaveLength(ORDERS)
    expect(ms).toBeLessThan(BUDGET_MS)
  })
})

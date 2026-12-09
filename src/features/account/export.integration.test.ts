import { beforeEach, describe, expect, it } from "vitest"

import { placeOrder } from "@/features/orders/place"
import {
  createProduct,
  createSavedAddress,
  createUser,
} from "@/test/factories"
import { resetDb } from "@/test/reset-db"

import { exportAccountData } from "./export"

beforeEach(resetDb)

async function buyer() {
  const user = await createUser()
  const address = await createSavedAddress(user.id)
  const product = await createProduct({
    name: "Export Tee",
  })
  const result = await placeOrder({
    userId: user.id,
    addressId: address.id,
    idempotencyKey: crypto.randomUUID(),
    items: [
      { productId: product.id, size: "M", quantity: 1 },
    ],
  })
  if (!result.ok) throw new Error("not placed")
  return { user, result }
}

describe("exportAccountData", () => {
  it("REQ-PRV-05: gives the user's profile, addresses and orders", async () => {
    const { user, result } = await buyer()

    const data = await exportAccountData(user)

    expect(data.profile).toEqual({
      name: user.name,
      email: user.email,
    })
    expect(data.addresses).toHaveLength(1)
    expect(data.orders).toHaveLength(1)
    expect(data.orders[0]).toMatchObject({
      number: result.number,
      shipName: "Ada Lovelace",
      items: [
        expect.objectContaining({ name: "Export Tee" }),
      ],
    })
  })

  it("NFR-SEC-05: contains nothing that belongs to someone else", async () => {
    const mine = await buyer()
    const theirs = await buyer()

    const data = await exportAccountData(mine.user)

    expect(JSON.stringify(data)).not.toContain(
      theirs.user.email
    )
    expect(JSON.stringify(data)).not.toContain(
      theirs.result.number
    )
    expect(data.orders).toHaveLength(1)
  })
})

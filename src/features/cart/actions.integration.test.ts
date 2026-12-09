import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"

import { resetDb } from "@/test/reset-db"

import { loadCartProducts } from "./actions"

vi.mock("next/headers", () => ({
  headers: async () =>
    new Headers({ "x-forwarded-for": "203.0.113.7" }),
}))

beforeEach(resetDb)

describe("loadCartProducts", () => {
  it("NFR-SEC-07: stops answering an address that asks too often", async () => {
    for (let i = 0; i < 60; i += 1)
      await loadCartProducts([])

    await expect(loadCartProducts([])).rejects.toThrow(
      "Too many requests"
    )
  })
})

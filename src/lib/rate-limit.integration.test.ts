import { beforeEach, describe, expect, it } from "vitest"

import { resetDb } from "@/test/reset-db"

import { clientAddress, takeRequest } from "./rate-limit"

beforeEach(resetDb)

describe("takeRequest", () => {
  it("NFR-SEC-07: allows up to the limit and refuses the next request", async () => {
    const results = []
    for (let i = 0; i < 4; i += 1)
      results.push(
        await takeRequest("test", "a", 3, 60_000)
      )

    expect(results).toEqual([true, true, true, false])
  })

  it("keeps different keys and different scopes apart", async () => {
    await takeRequest("test", "a", 1, 60_000)

    expect(await takeRequest("test", "a", 1, 60_000)).toBe(
      false
    )
    expect(await takeRequest("test", "b", 1, 60_000)).toBe(
      true
    )
    expect(await takeRequest("other", "a", 1, 60_000)).toBe(
      true
    )
  })

  it("starts a new window once the old one has passed", async () => {
    expect(await takeRequest("test", "a", 1, 50)).toBe(true)
    expect(await takeRequest("test", "a", 1, 50)).toBe(
      false
    )

    await new Promise((resolve) => setTimeout(resolve, 80))

    expect(await takeRequest("test", "a", 1, 50)).toBe(true)
  })

  it("counts requests that arrive together exactly", async () => {
    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        takeRequest("test", "a", 4, 60_000)
      )
    )

    expect(results.filter(Boolean)).toHaveLength(4)
  })
})

describe("clientAddress", () => {
  it("takes the first forwarded address, or says unknown", () => {
    expect(
      clientAddress(
        new Headers({
          "x-forwarded-for": "1.2.3.4, 10.0.0.1",
        })
      )
    ).toBe("1.2.3.4")
    expect(clientAddress(new Headers())).toBe("unknown")
  })
})

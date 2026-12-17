import { beforeEach, describe, expect, it } from "vitest"

import { resetDb } from "@/test/reset-db"

import { clientAddress, takeRequest } from "./rate-limit"

beforeEach(resetDb)

describe("takeRequest", () => {
  it("allows up to the limit and refuses the next request", async () => {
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
  it("takes the last forwarded address, or says unknown", () => {
    expect(
      clientAddress(
        new Headers({
          "x-forwarded-for": "9.9.9.9, 203.0.113.7",
        })
      )
    ).toBe("203.0.113.7")
    expect(
      clientAddress(
        new Headers({ "x-forwarded-for": "203.0.113.7" })
      )
    ).toBe("203.0.113.7")
    expect(clientAddress(new Headers())).toBe("unknown")
  })

  it("gives a made-up leading entry no bucket of its own", () => {
    const real = "203.0.113.7"
    const addresses = ["1.1.1.1", "2.2.2.2", "3.3.3.3"].map(
      (fake) =>
        clientAddress(
          new Headers({
            "x-forwarded-for": `${fake}, ${real}`,
          })
        )
    )
    expect(new Set(addresses)).toEqual(new Set([real]))
  })
})

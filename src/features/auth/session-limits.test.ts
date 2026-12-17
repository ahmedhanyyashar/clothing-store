import { describe, expect, it } from "vitest"

import { sessionRefusal } from "./session-limits"

const now = new Date("2026-06-30T12:00:00Z")
const ago = (hours: number) =>
  new Date(now.getTime() - hours * 3_600_000)

describe("sessionRefusal", () => {
  it("lets a fresh session through", () => {
    expect(
      sessionRefusal(
        { createdAt: ago(1), updatedAt: ago(1) },
        "USER",
        now
      )
    ).toBeNull()
  })

  it("refuses a shopper session older than 30 days", () => {
    const fresh = {
      createdAt: ago(29 * 24),
      updatedAt: ago(1),
    }
    const old = {
      createdAt: ago(31 * 24),
      updatedAt: ago(1),
    }
    expect(sessionRefusal(fresh, "USER", now)).toBeNull()
    expect(sessionRefusal(old, "USER", now)).toBe("too old")
  })

  it("refuses an admin session older than 12 hours", () => {
    const fresh = { createdAt: ago(11), updatedAt: ago(1) }
    const old = { createdAt: ago(13), updatedAt: ago(1) }
    expect(sessionRefusal(fresh, "ADMIN", now)).toBeNull()
    expect(sessionRefusal(old, "ADMIN", now)).toBe(
      "too old"
    )
    // the same age is fine for a shopper
    expect(sessionRefusal(old, "USER", now)).toBeNull()
  })

  it("refuses a session unused for more than 7 days", () => {
    const session = {
      createdAt: ago(10 * 24),
      updatedAt: ago(8 * 24),
    }
    expect(sessionRefusal(session, "USER", now)).toBe(
      "unused"
    )
    expect(
      sessionRefusal(
        { ...session, updatedAt: ago(6 * 24) },
        "USER",
        now
      )
    ).toBeNull()
  })
})

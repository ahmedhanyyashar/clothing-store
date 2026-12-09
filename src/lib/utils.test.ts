import { describe, expect, it } from "vitest"

import { getSafeRedirect } from "./utils"

describe("getSafeRedirect", () => {
  it("REQ-ACC-03: keeps a path on this site", () => {
    expect(getSafeRedirect("/orders?page=2")).toBe(
      "/orders?page=2"
    )
  })

  it.each([
    ["an absolute URL", "https://evil.example/phish"],
    ["a protocol-relative URL", "//evil.example"],
    ["a backslash trick", "/\\evil.example"],
    ["a relative path", "orders"],
    ["nothing", null],
    ["an empty string", ""],
  ])("REQ-ACC-03: falls back for %s", (_label, value) => {
    expect(getSafeRedirect(value)).toBe("/")
  })

  it("REQ-ACC-03: uses the given fallback", () => {
    expect(getSafeRedirect(null, "/account")).toBe(
      "/account"
    )
  })
})

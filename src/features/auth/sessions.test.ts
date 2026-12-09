import { describe, expect, it } from "vitest"

import { describeDevice } from "./sessions"

describe("describeDevice", () => {
  it("names the browser and the system", () => {
    expect(
      describeDevice(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36 Edg/126.0"
      )
    ).toBe("Edge on Windows")
    expect(
      describeDevice(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
      )
    ).toBe("Safari on iOS")
  })

  it("says so when there is nothing to read", () => {
    expect(describeDevice(null)).toBe("Unknown device")
  })
})

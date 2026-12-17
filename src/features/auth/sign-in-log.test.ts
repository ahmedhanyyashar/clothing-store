import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"

import { logger } from "@/lib/logger"

import { logFailedSignIn } from "./sign-in-log"

vi.mock("@/lib/logger", () => ({
  logger: { warn: vi.fn(), info: vi.fn(), error: vi.fn() },
}))

beforeEach(() => vi.clearAllMocks())

describe("logFailedSignIn", () => {
  it("logs a refused email sign-in", () => {
    logFailedSignIn(
      "/sign-in/email",
      new Error("Invalid email or password")
    )

    expect(logger.warn).toHaveBeenCalledWith(
      "sign-in failed"
    )
  })

  it("logs nothing for a sign-in that worked", () => {
    logFailedSignIn("/sign-in/email", {
      user: { id: "u1" },
    })

    expect(logger.warn).not.toHaveBeenCalled()
  })

  it("logs nothing for a refusal on another endpoint", () => {
    logFailedSignIn("/change-password", new Error("wrong"))

    expect(logger.warn).not.toHaveBeenCalled()
  })
})

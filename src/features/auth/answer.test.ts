import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"

import { logger } from "@/lib/logger"

import { answer } from "./answer"

vi.mock("@/lib/logger", () => ({
  logger: { warn: vi.fn(), info: vi.fn(), error: vi.fn() },
}))

const request = new Request("http://localhost/api/auth/x")

beforeEach(() => vi.clearAllMocks())

describe("answer", () => {
  it("logs a 429 and answers it as a problem with Retry-After", async () => {
    const response = await answer(
      async () =>
        new Response("slow", {
          status: 429,
          headers: { "retry-after": "7" },
        }),
      request
    )

    expect(response.status).toBe(429)
    expect(response.headers.get("content-type")).toBe(
      "application/problem+json"
    )
    expect(response.headers.get("retry-after")).toBe("7")
    expect(logger.warn).toHaveBeenCalledWith(
      "rate limit hit",
      {
        scope: "auth",
      }
    )
  })

  it("passes any other answer through unlogged", async () => {
    const original = new Response("ok")

    expect(
      await answer(async () => original, request)
    ).toBe(original)
    expect(logger.warn).not.toHaveBeenCalled()
  })
})

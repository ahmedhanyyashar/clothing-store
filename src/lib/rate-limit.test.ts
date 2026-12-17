import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"

import { prisma } from "@/lib/db/client"
import { logger } from "@/lib/logger"

import { takeRequest } from "./rate-limit"

vi.mock("@/lib/db/client", () => ({
  prisma: { $queryRaw: vi.fn() },
}))
vi.mock("@/lib/logger", () => ({
  logger: { warn: vi.fn(), info: vi.fn(), error: vi.fn() },
}))

beforeEach(() => vi.clearAllMocks())

describe("takeRequest logging", () => {
  it("logs a warning, with the scope only, when the limit is used up", async () => {
    vi.mocked(prisma.$queryRaw).mockResolvedValue([
      { count: 4 },
    ])

    expect(
      await takeRequest("chat", "ip:1.2.3.4", 3, 1000)
    ).toBe(false)

    expect(logger.warn).toHaveBeenCalledWith(
      "rate limit hit",
      { scope: "chat" }
    )
  })

  it("logs nothing while the request is allowed", async () => {
    vi.mocked(prisma.$queryRaw).mockResolvedValue([
      { count: 3 },
    ])

    expect(await takeRequest("chat", "a", 3, 1000)).toBe(
      true
    )

    expect(logger.warn).not.toHaveBeenCalled()
  })
})

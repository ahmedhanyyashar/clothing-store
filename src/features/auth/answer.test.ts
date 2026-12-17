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

vi.mock("@/lib/db/client", () => ({
  prisma: { $queryRaw: vi.fn() },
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

  it("hands the library the trusted address, not a client-made one", async () => {
    const seen: (string | null)[] = []
    const handle = async (forwarded: Request) => {
      seen.push(forwarded.headers.get("x-client-address"))
      return new Response("ok")
    }
    const send = (headers: Record<string, string>) =>
      answer(
        handle,
        new Request("http://localhost/api/auth/x", {
          headers,
        })
      )

    await send({
      "x-forwarded-for": "9.9.9.9, 203.0.113.7",
    })
    await send({
      "x-forwarded-for": "8.8.8.8, 203.0.113.7",
    })
    await send({ "x-client-address": "7.7.7.7" })

    expect(seen).toEqual([
      "203.0.113.7",
      "203.0.113.7",
      null,
    ])
  })

  it("forwards the method, url and body of the request", async () => {
    let seen = ""
    await answer(
      async (forwarded) => {
        seen = `${forwarded.method} ${forwarded.url} ${await forwarded.text()}`
        return new Response("ok")
      },
      new Request("http://localhost/api/auth/x", {
        method: "POST",
        body: '{"a":1}',
      })
    )

    expect(seen).toBe(
      'POST http://localhost/api/auth/x {"a":1}'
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

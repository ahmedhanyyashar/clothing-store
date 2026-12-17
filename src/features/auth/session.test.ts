import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"

import { auth } from "@/features/auth/auth"
import { logger } from "@/lib/logger"

import { requireRole, requireUser } from "./session"

vi.mock("@/lib/logger", () => ({
  logger: { warn: vi.fn(), info: vi.fn(), error: vi.fn() },
}))

vi.mock("@/features/auth/auth", () => ({
  auth: { api: { getSession: vi.fn() } },
}))
vi.mock("next/headers", () => ({
  headers: vi.fn().mockResolvedValue(new Headers()),
}))
// like the real ones, these end the request by throwing
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`redirect:${url}`)
  }),
  notFound: vi.fn(() => {
    throw new Error("not-found")
  }),
}))

vi.mock("@/lib/db/client", () => ({
  prisma: {
    session: { deleteMany: vi.fn().mockResolvedValue({}) },
  },
}))

function signedInAs(
  role: "USER" | "ADMIN",
  startedHoursAgo = 1
) {
  const at = new Date(
    Date.now() - startedHoursAgo * 3_600_000
  )
  vi.mocked(auth.api.getSession).mockResolvedValue({
    session: {
      id: "s1",
      createdAt: at,
      updatedAt: new Date(),
    },
    user: {
      id: "u1",
      name: "Ada",
      email: "ada@example.com",
      role,
    },
  } as never)
}

describe("requireUser", () => {
  beforeEach(() => {
    vi.mocked(auth.api.getSession).mockReset()
  })

  it("returns the signed-in user", async () => {
    signedInAs("USER")

    await expect(
      requireUser("/account")
    ).resolves.toMatchObject({
      email: "ada@example.com",
    })
  })

  it("refuses a session older than the limit: 30 days for a shopper, 12 hours for an admin", async () => {
    signedInAs("USER", 31 * 24)
    await expect(requireUser("/account")).rejects.toThrow(
      "redirect:/sign-in"
    )
    signedInAs("ADMIN", 13)
    await expect(requireUser("/admin")).rejects.toThrow(
      "redirect:/sign-in"
    )
  })

  it("sends a signed-out visitor to sign in, remembering where they were going", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(null)

    await expect(
      requireUser("/orders?page=2")
    ).rejects.toThrow(
      "redirect:/sign-in?redirect=%2Forders%3Fpage%3D2"
    )
  })
})

describe("requireRole", () => {
  beforeEach(() => {
    vi.mocked(auth.api.getSession).mockReset()
  })

  it("lets a user with the role through", async () => {
    signedInAs("ADMIN")

    await expect(
      requireRole("ADMIN", "/admin")
    ).resolves.toMatchObject({
      role: "ADMIN",
    })
  })

  it("answers 404 to a signed-in user without the role", async () => {
    signedInAs("USER")

    await expect(
      requireRole("ADMIN", "/admin")
    ).rejects.toThrow("not-found")
    expect(logger.warn).toHaveBeenCalledWith(
      "permission denied",
      { role: "ADMIN" }
    )
  })

  it("does not log a permission denial for a user with the role", async () => {
    signedInAs("ADMIN")
    vi.mocked(logger.warn).mockClear()

    await requireRole("ADMIN", "/admin")

    expect(logger.warn).not.toHaveBeenCalled()
  })

  it("sends a signed-out visitor to sign in first", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(null)

    await expect(
      requireRole("ADMIN", "/admin")
    ).rejects.toThrow("redirect:/sign-in")
  })
})

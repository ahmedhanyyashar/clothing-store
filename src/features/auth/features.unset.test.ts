import { describe, expect, it, vi } from "vitest"

import { auth } from "./auth"

vi.mock("@/lib/db/client", () => ({ prisma: {} }))
vi.mock("@/env", async (importOriginal) => {
  const original = await importOriginal<{
    env: Record<string, unknown>
  }>()
  return {
    env: {
      ...original.env,
      GOOGLE_CLIENT_ID: undefined,
      GOOGLE_CLIENT_SECRET: undefined,
      SMTP_URL: undefined,
    },
  }
})

describe("auth configuration without Google and mail", () => {
  it("lists no provider and requires no verification", () => {
    expect(auth.options.socialProviders).toEqual({})
    expect(
      auth.options.emailAndPassword
        ?.requireEmailVerification
    ).toBe(false)
    expect(
      auth.options.emailVerification?.sendOnSignUp
    ).toBe(false)
  })
})

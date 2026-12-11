import { describe, expect, it, vi } from "vitest"

import { auth } from "./auth"
import { authFeatures } from "./features"

vi.mock("@/lib/db/client", () => ({ prisma: {} }))

const google = {
  GOOGLE_CLIENT_ID: "x.apps.googleusercontent.com",
  GOOGLE_CLIENT_SECRET: "secret",
}

describe("authFeatures", () => {
  it("enables Google only when both values are set", () => {
    expect(authFeatures(google).google).toBe(true)
    expect(
      authFeatures({
        GOOGLE_CLIENT_ID: google.GOOGLE_CLIENT_ID,
      }).google
    ).toBe(false)
    expect(
      authFeatures({
        GOOGLE_CLIENT_SECRET: google.GOOGLE_CLIENT_SECRET,
      }).google
    ).toBe(false)
    expect(authFeatures({}).google).toBe(false)
  })

  it("enables mail only when SMTP_URL is set", () => {
    expect(
      authFeatures({ SMTP_URL: "smtp://localhost:1025" })
        .mail
    ).toBe(true)
    expect(authFeatures({}).mail).toBe(false)
  })
})

describe("auth configuration", () => {
  // the test environment sets all three values
  it("lists the Google provider and requires verification", () => {
    expect(
      Object.keys(auth.options.socialProviders ?? {})
    ).toEqual(["google"])
    expect(
      auth.options.emailAndPassword
        ?.requireEmailVerification
    ).toBe(true)
    expect(
      auth.options.emailVerification?.sendOnSignUp
    ).toBe(true)
  })
})

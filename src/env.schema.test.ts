// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest"

const OPTIONAL = {
  GOOGLE_CLIENT_ID:
    "test-client.apps.googleusercontent.com",
  GOOGLE_CLIENT_SECRET: "test-client-secret",
  SMTP_URL: "smtp://localhost:1025",
} as const

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

async function load(
  overrides: Record<string, string | undefined>
) {
  for (const [key, value] of Object.entries(overrides))
    vi.stubEnv(key, value)
  vi.resetModules()
  return (await import("./env")).env
}

describe("optional variables", () => {
  for (const [key, value] of Object.entries(OPTIONAL)) {
    it(`${key} may be unset`, async () => {
      const env = await load({
        ...OPTIONAL,
        [key]: undefined,
      })
      expect(
        env[key as keyof typeof OPTIONAL]
      ).toBeUndefined()
    })

    it(`${key} is read when set`, async () => {
      const env = await load({ ...OPTIONAL })
      expect(env[key as keyof typeof OPTIONAL]).toBe(value)
    })
  }

  it("all three may be unset together", async () => {
    const env = await load({
      GOOGLE_CLIENT_ID: undefined,
      GOOGLE_CLIENT_SECRET: undefined,
      SMTP_URL: undefined,
    })
    expect(env.EMAIL_FROM).toBeTruthy()
  })

  it("a set value is still checked", async () => {
    await expect(
      load({ GOOGLE_CLIENT_ID: "not-a-google-id" })
    ).rejects.toThrow()
  })

  it("STRIPE_SECRET_KEY takes a secret or a restricted key", async () => {
    for (const key of ["sk_test_x", "rk_test_x"]) {
      const env = await load({ STRIPE_SECRET_KEY: key })
      expect(env.STRIPE_SECRET_KEY).toBe(key)
    }
    await expect(
      load({ STRIPE_SECRET_KEY: "pk_test_x" })
    ).rejects.toThrow()
  })

  it("EMAIL_FROM stays required", async () => {
    await expect(
      load({ EMAIL_FROM: undefined })
    ).rejects.toThrow()
  })
})

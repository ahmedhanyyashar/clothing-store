import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"

import { prisma } from "@/lib/db/client"
import { resetDb } from "@/test/reset-db"

const warn = vi.hoisted(() => vi.fn())
const createTransport = vi.hoisted(() => vi.fn())

vi.mock("@/lib/logger", () => ({
  logger: { warn, error: vi.fn(), info: vi.fn() },
}))
vi.mock("nodemailer", () => ({
  default: { createTransport },
}))

const message = {
  to: "ada@example.com",
  subject: "Your order",
  html: "<p>Thanks</p>",
  text: "Thanks",
}

// a fresh module each time, so the "warned once" state starts empty
async function loadMailer() {
  vi.stubEnv("SMTP_URL", undefined)
  vi.resetModules()
  return import("./mailer")
}

beforeEach(async () => {
  await resetDb()
  warn.mockClear()
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe("sendEmail without SMTP_URL", () => {
  it("keeps the message as unsent and does not throw", async () => {
    const { sendEmail } = await loadMailer()

    await expect(
      sendEmail(message)
    ).resolves.toBeUndefined()

    const kept = await prisma.emailOutbox.findMany()
    expect(kept).toHaveLength(1)
    expect(kept[0]).toMatchObject({ to: "ada@example.com" })
    expect(kept[0].lastError).toContain("SMTP_URL")
    expect(createTransport).not.toHaveBeenCalled()
  })

  it("warns once, at the first call", async () => {
    const { sendEmail } = await loadMailer()

    await sendEmail(message)
    await sendEmail(message)

    expect(warn).toHaveBeenCalledTimes(1)
    expect(await prisma.emailOutbox.count()).toBe(2)
  })

  it("leaves kept messages and their attempts alone on retry", async () => {
    const { sendEmail, retryFailedEmails } =
      await loadMailer()
    await sendEmail(message)
    const [before] = await prisma.emailOutbox.findMany()

    expect(await retryFailedEmails()).toEqual({
      checked: 0,
      sent: 0,
    })
    const [after] = await prisma.emailOutbox.findMany()
    expect(after.attempts).toBe(before.attempts)
  })
})

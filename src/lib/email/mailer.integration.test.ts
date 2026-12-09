import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"

import { prisma } from "@/lib/db/client"
import { resetDb } from "@/test/reset-db"

import {
  MAX_ATTEMPTS,
  retryFailedEmails,
  sendEmail,
} from "./mailer"

const sendMail = vi.hoisted(() => vi.fn())

vi.mock("nodemailer", () => ({
  default: { createTransport: () => ({ sendMail }) },
}))

const message = {
  to: "ada@example.com",
  subject: "Your order",
  html: "<p>Thanks</p>",
  text: "Thanks",
}

beforeEach(async () => {
  await resetDb()
  sendMail.mockReset()
  sendMail.mockResolvedValue({})
})

describe("sendEmail", () => {
  it("NFR-REL-03: sends a message and keeps nothing", async () => {
    await sendEmail(message)

    expect(sendMail).toHaveBeenCalledOnce()
    expect(await prisma.emailOutbox.count()).toBe(0)
  })

  it("NFR-REL-03: keeps a message the mail server refused, without throwing", async () => {
    sendMail.mockRejectedValue(new Error("smtp down"))

    await expect(
      sendEmail(message)
    ).resolves.toBeUndefined()

    expect(
      await prisma.emailOutbox.findFirstOrThrow()
    ).toMatchObject({
      to: "ada@example.com",
      subject: "Your order",
      attempts: 1,
      lastError: expect.stringContaining("smtp down"),
    })
  })

  it("sends nothing to an address that cannot receive mail", async () => {
    await sendEmail({
      ...message,
      to: "demo@clothing-store.example",
    })

    expect(sendMail).not.toHaveBeenCalled()
    expect(await prisma.emailOutbox.count()).toBe(0)
  })
})

describe("retryFailedEmails", () => {
  async function keepOne() {
    sendMail.mockRejectedValueOnce(new Error("smtp down"))
    await sendEmail(message)
    sendMail.mockClear()
  }

  it("NFR-REL-03: delivers a kept message once the mail server is back, and removes it", async () => {
    await keepOne()

    expect(await retryFailedEmails()).toEqual({
      checked: 1,
      sent: 1,
    })

    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "ada@example.com",
        subject: "Your order",
      })
    )
    expect(await prisma.emailOutbox.count()).toBe(0)
  })

  it("counts each failed attempt and stops at the limit", async () => {
    await keepOne()
    sendMail.mockRejectedValue(new Error("still down"))

    for (let i = 0; i < MAX_ATTEMPTS + 2; i += 1)
      await retryFailedEmails()

    expect(
      await prisma.emailOutbox.findFirstOrThrow()
    ).toMatchObject({
      attempts: MAX_ATTEMPTS,
      lastError: expect.stringContaining("still down"),
    })
    expect(sendMail).toHaveBeenCalledTimes(MAX_ATTEMPTS - 1)
  })

  it("does nothing when nothing is waiting", async () => {
    expect(await retryFailedEmails()).toEqual({
      checked: 0,
      sent: 0,
    })
    expect(sendMail).not.toHaveBeenCalled()
  })
})

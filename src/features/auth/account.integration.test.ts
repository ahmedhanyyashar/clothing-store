import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"

import { auth } from "@/features/auth/auth"
import { hasPassword } from "@/features/auth/session"
import { placeOrder } from "@/features/orders/place"
import { prisma } from "@/lib/db/client"
import { sendEmail } from "@/lib/email/mailer"
import {
  createProduct,
  createSavedAddress,
} from "@/test/factories"
import { resetDb } from "@/test/reset-db"

vi.mock("@/lib/email/mailer", () => ({
  sendEmail: vi.fn().mockResolvedValue(undefined),
}))

const account = {
  name: "Ada Lovelace",
  email: "ada@example.com",
  password: "a-long-enough-password",
}
const NEW_PASSWORD = "another-long-password"

/** Signs a new, verified user in and returns the headers a browser would send. */
async function signedIn() {
  await auth.api.signUpEmail({ body: account })
  const message = vi.mocked(sendEmail).mock.lastCall?.[0]
  const link = message?.text.match(/https?:\/\/\S+/)?.[0]
  const token = new URL(link!).searchParams.get("token")!
  await auth.api.verifyEmail({ query: { token } })

  const { headers } = await auth.api.signInEmail({
    body: {
      email: account.email,
      password: account.password,
    },
    returnHeaders: true,
  })
  const cookie = headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ")
  vi.mocked(sendEmail).mockClear()
  return new Headers({ cookie })
}

const userCount = () => prisma.user.count()

beforeEach(async () => {
  await resetDb()
  vi.mocked(sendEmail).mockClear()
})

describe("changing the password", () => {
  it("replaces the password and tells the owner by email", async () => {
    const headers = await signedIn()

    await auth.api.changePassword({
      headers,
      body: {
        currentPassword: account.password,
        newPassword: NEW_PASSWORD,
      },
    })

    await expect(
      auth.api.signInEmail({
        body: {
          email: account.email,
          password: account.password,
        },
      })
    ).rejects.toMatchObject({ status: "UNAUTHORIZED" })
    const result = await auth.api.signInEmail({
      body: {
        email: account.email,
        password: NEW_PASSWORD,
      },
    })
    expect(result.user.email).toBe(account.email)

    expect(sendEmail).toHaveBeenCalledOnce()
    expect(sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: account.email,
        subject: "Your Clothing Store password was changed",
      })
    )
  })

  it("refuses a wrong current password, and sends no email", async () => {
    const headers = await signedIn()

    await expect(
      auth.api.changePassword({
        headers,
        body: {
          currentPassword: "not-the-password-at-all",
          newPassword: NEW_PASSWORD,
        },
      })
    ).rejects.toMatchObject({ status: "BAD_REQUEST" })

    expect(sendEmail).not.toHaveBeenCalled()
    const result = await auth.api.signInEmail({
      body: {
        email: account.email,
        password: account.password,
      },
    })
    expect(result.user.email).toBe(account.email)
  })

  it("can end the user's other sessions", async () => {
    const headers = await signedIn()
    await auth.api.signInEmail({
      body: {
        email: account.email,
        password: account.password,
      },
    })
    expect(await prisma.session.count()).toBeGreaterThan(1)

    await auth.api.changePassword({
      headers,
      body: {
        currentPassword: account.password,
        newPassword: NEW_PASSWORD,
        revokeOtherSessions: true,
      },
    })

    expect(await prisma.session.count()).toBe(1)
  })

  it("needs a signed-in user", async () => {
    await signedIn()

    await expect(
      auth.api.changePassword({
        headers: new Headers(),
        body: {
          currentPassword: account.password,
          newPassword: NEW_PASSWORD,
        },
      })
    ).rejects.toMatchObject({ status: "UNAUTHORIZED" })
  })
})

describe("deleting the account", () => {
  it("removes the user and everything tied to them", async () => {
    const headers = await signedIn()

    await auth.api.deleteUser({
      headers,
      body: { password: account.password },
    })

    expect(await userCount()).toBe(0)
    expect(await prisma.session.count()).toBe(0)
    expect(await prisma.account.count()).toBe(0)
  })

  it("keeps the account when the password is wrong", async () => {
    const headers = await signedIn()

    await expect(
      auth.api.deleteUser({
        headers,
        body: { password: "not-the-password-at-all" },
      })
    ).rejects.toMatchObject({ status: "BAD_REQUEST" })

    expect(await userCount()).toBe(1)
  })
})

describe("hasPassword", () => {
  it("is true for a user who signed up with a password", async () => {
    await signedIn()
    const user = await prisma.user.findFirstOrThrow()

    expect(await hasPassword(user.id)).toBe(true)
  })

  it("is false for a user who only signs in with Google", async () => {
    const user = await prisma.user.create({
      data: {
        id: "google-user",
        name: "Grace",
        email: "grace@example.com",
        emailVerified: true,
        accounts: {
          create: {
            id: "acc-1",
            accountId: "google-123",
            providerId: "google",
          },
        },
      },
    })

    expect(await hasPassword(user.id)).toBe(false)
  })
})

describe("deleting an account that has orders", () => {
  /** Places one order for the signed-in user and returns its id. */
  async function orderPlaced() {
    const user = await prisma.user.findFirstOrThrow()
    const address = await createSavedAddress(user.id)
    const product = await createProduct()
    const result = await placeOrder({
      userId: user.id,
      addressId: address.id,
      idempotencyKey: crypto.randomUUID(),
      items: [
        { productId: product.id, size: "M", quantity: 1 },
      ],
    })
    if (!result.ok) throw new Error("not placed")
    return result.orderId
  }

  it("refuses while an order is still on its way, and changes nothing", async () => {
    const headers = await signedIn()
    const orderId = await orderPlaced()

    await expect(
      auth.api.deleteUser({
        headers,
        body: { password: account.password },
      })
    ).rejects.toMatchObject({ status: "BAD_REQUEST" })

    expect(await userCount()).toBe(1)
    const order = await prisma.order.findUniqueOrThrow({
      where: { id: orderId },
    })
    expect(order.shipName).toBe("Ada Lovelace")
    expect(order.userId).not.toBeNull()
  })

  it("keeps a finished order but removes the person from it", async () => {
    const headers = await signedIn()
    const orderId = await orderPlaced()
    await prisma.order.update({
      where: { id: orderId },
      data: { status: "DELIVERED" },
    })

    await auth.api.deleteUser({
      headers,
      body: { password: account.password },
    })

    expect(await userCount()).toBe(0)
    const order = await prisma.order.findUniqueOrThrow({
      where: { id: orderId },
      include: { items: true },
    })
    expect(order).toMatchObject({
      userId: null,
      shipName: "Deleted customer",
      shipPhone: "",
      shipLine1: "Deleted",
      shipCity: "Deleted",
      status: "DELIVERED",
    })
    expect(order.items).toHaveLength(1)
  })

  it("allows deleting once the order is cancelled", async () => {
    const headers = await signedIn()
    const orderId = await orderPlaced()
    await prisma.order.update({
      where: { id: orderId },
      data: { status: "CANCELLED" },
    })

    await auth.api.deleteUser({
      headers,
      body: { password: account.password },
    })

    expect(await userCount()).toBe(0)
  })
})

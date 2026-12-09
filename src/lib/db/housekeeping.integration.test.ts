import { beforeEach, describe, expect, it } from "vitest"

import { prisma } from "@/lib/db/client"
import { createUser } from "@/test/factories"
import { resetDb } from "@/test/reset-db"

import {
  CONVERSATIONS_KEPT_MS,
  deleteStaleRows,
  RATE_LIMIT_KEPT_MS,
  UNVERIFIED_KEPT_MS,
} from "./housekeeping"

beforeEach(() => resetDb())

const now = new Date("2026-11-20T12:00:00Z")

describe("NFR-OPS-06: deleteStaleRows", () => {
  it("REQ-AST-01: removes assistant conversations nobody has added to for 90 days", async () => {
    const user = await createUser()
    await prisma.conversation.create({
      data: { id: "c-new", userId: user.id },
    })
    await prisma.conversation.create({
      data: { id: "c-old", userId: user.id },
    })
    await prisma.$executeRaw`UPDATE conversation SET "updatedAt" = ${new Date(
      now.getTime() - CONVERSATIONS_KEPT_MS - 1000
    )} WHERE id = 'c-old'`

    const result = await deleteStaleRows(now)

    expect(result.conversations).toBe(1)
    expect(
      (await prisma.conversation.findMany()).map(
        (c) => c.id
      )
    ).toEqual(["c-new"])
  })

  it("removes rate-limit rows past their window and keeps recent ones", async () => {
    await prisma.rateLimit.createMany({
      data: [
        {
          id: "old",
          key: "old",
          count: 3,
          lastRequest: BigInt(
            now.getTime() - RATE_LIMIT_KEPT_MS - 1
          ),
        },
        {
          id: "new",
          key: "new",
          count: 1,
          lastRequest: BigInt(now.getTime() - 1000),
        },
      ],
    })

    const result = await deleteStaleRows(now)

    expect(result.rateLimits).toBe(1)
    expect(
      (await prisma.rateLimit.findMany()).map((r) => r.key)
    ).toEqual(["new"])
  })

  it("removes expired sessions and verification links only", async () => {
    const user = await createUser()
    await prisma.session.createMany({
      data: [
        {
          id: "s-old",
          token: "t1",
          userId: user.id,
          expiresAt: new Date(now.getTime() - 1000),
        },
        {
          id: "s-new",
          token: "t2",
          userId: user.id,
          expiresAt: new Date(now.getTime() + 1000),
        },
      ],
    })
    await prisma.verification.createMany({
      data: [
        {
          id: "v-old",
          identifier: "a",
          value: "x",
          expiresAt: new Date(now.getTime() - 1000),
        },
        {
          id: "v-new",
          identifier: "b",
          value: "y",
          expiresAt: new Date(now.getTime() + 1000),
        },
      ],
    })

    const result = await deleteStaleRows(now)

    expect(result.sessions).toBe(1)
    expect(result.verifications).toBe(1)
    expect(
      (await prisma.session.findMany()).map((s) => s.id)
    ).toEqual(["s-new"])
  })

  it("removes an account that never verified its address, but not a recent or verified one", async () => {
    const old = new Date(
      now.getTime() - UNVERIFIED_KEPT_MS - 1000
    )
    await prisma.user.createMany({
      data: [
        {
          id: "u-stale",
          name: "Stale",
          email: "stale@example.com",
          emailVerified: false,
          createdAt: old,
        },
        {
          id: "u-fresh",
          name: "Fresh",
          email: "fresh@example.com",
          emailVerified: false,
          createdAt: new Date(now.getTime() - 1000),
        },
        {
          id: "u-verified",
          name: "Verified",
          email: "verified@example.com",
          emailVerified: true,
          createdAt: old,
        },
      ],
    })

    const result = await deleteStaleRows(now)

    expect(result.accounts).toBe(1)
    expect(
      (
        await prisma.user.findMany({
          orderBy: { id: "asc" },
        })
      ).map((u) => u.id)
    ).toEqual(["u-fresh", "u-verified"])
  })
})

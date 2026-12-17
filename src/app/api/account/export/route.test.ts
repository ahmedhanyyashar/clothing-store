import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"

import { exportAccountData } from "@/features/account/export"
import { getSession } from "@/features/auth/session"

import { GET } from "./route"

vi.mock("@/features/auth/session", () => ({
  getSession: vi.fn(),
}))
vi.mock("@/features/account/export", () => ({
  exportAccountData: vi.fn(),
}))

beforeEach(() => vi.clearAllMocks())

describe("GET /api/account/export", () => {
  it("answers 401 as a problem when signed out", async () => {
    vi.mocked(getSession).mockResolvedValue(null)

    const response = await GET()

    expect(response.status).toBe(401)
    expect(response.headers.get("content-type")).toBe(
      "application/problem+json"
    )
    expect(exportAccountData).not.toHaveBeenCalled()
  })

  it("sends the signed-in user's data as a download", async () => {
    const user = { id: "u1" }
    vi.mocked(getSession).mockResolvedValue({
      user,
    } as never)
    vi.mocked(exportAccountData).mockResolvedValue({
      ok: true,
    } as never)

    const response = await GET()

    expect(response.status).toBe(200)
    expect(exportAccountData).toHaveBeenCalledWith(user)
    expect(await response.json()).toEqual({ ok: true })
  })
})

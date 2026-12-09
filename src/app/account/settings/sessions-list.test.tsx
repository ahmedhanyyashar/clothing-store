import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { axe } from "jest-axe"
import { describe, expect, it, vi } from "vitest"

import { SessionsList } from "./sessions-list"

const { refresh, revokeSessionAction, revokeOthers } =
  vi.hoisted(() => ({
    refresh: vi.fn(),
    revokeSessionAction: vi.fn(),
    revokeOthers: vi.fn(),
  }))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}))
vi.mock("sonner", () => ({ toast: { success: vi.fn() } }))
vi.mock("@/features/account/actions", () => ({
  revokeSessionAction,
  revokeOtherSessionsAction: revokeOthers,
}))

const sessions = [
  {
    id: "s1",
    device: "Chrome on Windows",
    ipAddress: "10.0.0.1",
    createdAt: new Date("2026-11-20T10:00:00Z"),
    current: true,
  },
  {
    id: "s2",
    device: "Safari on iOS",
    ipAddress: null,
    createdAt: new Date("2026-11-18T10:00:00Z"),
    current: false,
  },
]

describe("SessionsList", () => {
  it("REQ-ACC-12: marks this device and offers sign out only for the others", () => {
    render(<SessionsList sessions={sessions} />)

    expect(
      screen.getByText("This device")
    ).toBeInTheDocument()
    expect(
      screen.getAllByRole("button", { name: "Sign out" })
    ).toHaveLength(1)
  })

  it("REQ-ACC-12: signs a device out and shows the list again", async () => {
    revokeSessionAction.mockResolvedValue({ ok: true })
    render(<SessionsList sessions={sessions} />)

    await userEvent.click(
      screen.getByRole("button", { name: "Sign out" })
    )

    expect(revokeSessionAction).toHaveBeenCalledWith("s2")
    await vi.waitFor(() =>
      expect(refresh).toHaveBeenCalled()
    )
  })

  it("offers to sign out every other device when there are some", () => {
    render(<SessionsList sessions={sessions} />)

    expect(
      screen.getByRole("button", {
        name: "Sign out all other devices",
      })
    ).toBeInTheDocument()
  })

  it("has no accessibility violations", async () => {
    const { container } = render(
      <SessionsList sessions={sessions} />
    )

    expect(await axe(container)).toHaveNoViolations()
  })
})

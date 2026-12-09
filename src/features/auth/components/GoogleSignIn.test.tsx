import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"

import { authClient } from "@/features/auth/client"

import { GoogleSignIn } from "./GoogleSignIn"

vi.mock("@/features/auth/client", () => ({
  authClient: { signIn: { social: vi.fn() } },
}))

describe("GoogleSignIn", () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it("REQ-ACC-04: signs in with Google and returns the visitor to where they were going", async () => {
    vi.mocked(authClient.signIn.social).mockResolvedValue({
      data: {},
      error: null,
    } as never)
    render(<GoogleSignIn redirectTo="/cart" />)

    await userEvent.click(
      screen.getByRole("button", {
        name: "Continue with Google",
      })
    )

    expect(authClient.signIn.social).toHaveBeenCalledWith({
      provider: "google",
      callbackURL: "/cart",
    })
  })

  it("REQ-ACC-04: tells the visitor when Google sign-in fails", async () => {
    vi.mocked(authClient.signIn.social).mockResolvedValue({
      data: null,
      error: { message: "Google is unavailable" },
    } as never)
    render(<GoogleSignIn redirectTo="/" />)

    await userEvent.click(
      screen.getByRole("button", {
        name: "Continue with Google",
      })
    )

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent("Google is unavailable")
  })
})

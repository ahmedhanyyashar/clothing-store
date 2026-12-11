import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import SignInPage from "./page"

vi.mock("@/env", () => ({ env: {} }))
vi.mock("@/features/auth/client", () => ({
  authClient: {
    signIn: { email: vi.fn(), social: vi.fn() },
    sendVerificationEmail: vi.fn(),
  },
}))
vi.mock("@/features/auth/components/DemoSignIn", () => ({
  DemoSignIn: () => null,
}))

describe("sign-in page without Google", () => {
  it("shows the email form and no Google button", async () => {
    render(
      await SignInPage({
        searchParams: Promise.resolve({}),
      })
    )

    expect(
      screen.getByRole("button", { name: "Sign in" })
    ).toBeInTheDocument()
    expect(
      screen.queryByRole("button", {
        name: /continue with google/i,
      })
    ).not.toBeInTheDocument()
    expect(screen.queryByText(/google/i)).toBeNull()
  })
})

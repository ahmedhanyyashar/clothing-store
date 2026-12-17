import { expect, test } from "./support/test"

// Sends real requests through the running server, the only place the auth
// route sees the request object the framework builds.
test("the auth route answers a session read and a sign-in", async ({
  request,
  baseURL,
}) => {
  const session = await request.get("/api/auth/get-session")
  expect(session.status()).toBe(200)

  const signIn = await request.post(
    "/api/auth/sign-in/email",
    {
      headers: { origin: baseURL! },
      data: {
        email: "nobody-route@example.com",
        password: "wrong-password-here",
      },
    }
  )
  expect(signIn.status()).toBe(401)
})

// The framework answers a foreign-origin server action with 500 and an error
// digest; the proxy refuses it first, with 403, and the action does not run.
test("a server action posted from another origin is refused with 403", async ({
  request,
}) => {
  const response = await request.post("/cart", {
    headers: {
      origin: "https://evil.example.net",
      "next-action": "00".repeat(20),
      "content-type": "text/plain;charset=UTF-8",
    },
    data: "[]",
  })
  expect(response.status()).toBe(403)
  expect(await response.text()).not.toContain("digest")
})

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

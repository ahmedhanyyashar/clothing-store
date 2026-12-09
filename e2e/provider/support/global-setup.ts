import { spawn } from "node:child_process"

import globalSetup from "../../support/global-setup"

const EVENTS = [
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "checkout.session.expired",
].join(",")
const FORWARD_TO =
  "http://localhost:3200/api/webhooks/stripe"

/** Prepares the database as the other end-to-end runs do, then starts the Stripe CLI forwarding events to the app. */
export default async function setup() {
  await globalSetup()

  const listener = spawn(
    "stripe",
    [
      "listen",
      "--events",
      EVENTS,
      "--forward-to",
      FORWARD_TO,
    ],
    {
      env: {
        ...process.env,
        STRIPE_API_KEY: process.env.STRIPE_TEST_SECRET_KEY,
      },
    }
  )
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(
      () =>
        reject(
          new Error("stripe listen did not become ready")
        ),
      30_000
    )
    const watch = (chunk: Buffer) => {
      if (chunk.toString().includes("Ready!")) {
        clearTimeout(timer)
        resolve()
      }
    }
    listener.stdout.on("data", watch)
    listener.stderr.on("data", watch)
    listener.on("exit", (code) =>
      reject(new Error(`stripe listen exited with ${code}`))
    )
  })

  return () => {
    listener.removeAllListeners("exit")
    listener.kill()
  }
}

// pnpm payments:check
//
// Checks that the Stripe key in the environment can take a card payment: it
// opens a Checkout Session for one dollar, reads it back and expires it, so
// nothing is charged and no order is touched. Runs by hand against .env, and
// as `node payments-check.mjs` in the app image (see scripts/bundle-seed.mjs),
// where it uses the server's own key. Exits 1 with Stripe's message when any
// step fails.
import { env } from "@/env"
import {
  CURRENCY,
  stripe,
} from "@/features/payments/stripe"

async function main() {
  const app = env.NEXT_PUBLIC_APP_URL
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: CURRENCY,
          unit_amount: 100,
          product_data: { name: "Payment check" },
        },
      },
    ],
    success_url: `${app}/`,
    cancel_url: `${app}/`,
  })
  if (!session.url)
    throw new Error(
      "Stripe returned no payment page address"
    )

  const read = await stripe.checkout.sessions.retrieve(
    session.id
  )
  if (read.status !== "open" || read.amount_total !== 100)
    throw new Error(
      `Unexpected session: ${read.status}, ${read.amount_total}`
    )

  await stripe.checkout.sessions.expire(session.id)
  console.log(`Payments check passed (${session.id}).`)
}

main().catch((error) => {
  console.error(
    `Payments check failed: ${error instanceof Error ? error.message : error}`
  )
  process.exitCode = 1
})

import { NextResponse } from "next/server"

import { env } from "@/env"
import { announcePayment } from "@/features/payments/notify"
import { stripe } from "@/features/payments/stripe"
import {
  handleStripeEvent,
  PaymentMismatchError,
} from "@/features/payments/webhook"
import { logger } from "@/lib/logger"

// The signature is the only authentication: Stripe signs the exact bytes of the
// body, so it is read as text and never parsed before it is verified.
export async function POST(request: Request) {
  const signature = request.headers.get("stripe-signature")
  if (!signature) {
    return NextResponse.json(
      { error: "Missing signature" },
      { status: 400 }
    )
  }

  const body = await request.text()
  let event
  try {
    event = stripe.webhooks.constructEvent(
      body,
      signature,
      env.STRIPE_WEBHOOK_SECRET
    )
  } catch {
    return NextResponse.json(
      { error: "Invalid signature" },
      { status: 400 }
    )
  }

  try {
    announcePayment(await handleStripeEvent(event))
  } catch (error) {
    // Answering with an error makes Stripe send the event again for days. That
    // helps when something was briefly unavailable, never for a wrong amount.
    if (error instanceof PaymentMismatchError) {
      logger.error(
        "stripe payment did not match its order",
        error
      )
      return NextResponse.json({ received: true })
    }
    logger.error("stripe webhook failed", error)
    return NextResponse.json(
      { error: "Failed" },
      { status: 500 }
    )
  }
  return NextResponse.json({ received: true })
}

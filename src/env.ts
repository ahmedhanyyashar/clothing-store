import { createEnv } from "@t3-oss/env-nextjs"
import { z } from "zod"

// Validated once at startup: a missing or malformed variable fails the boot
// with a readable error instead of surfacing later as a runtime bug. Every
// variable the app reads is declared here and nowhere else.
export const env = createEnv({
  server: {
    DATABASE_URL: z.url(),
    // SMTP connection URL, e.g. smtp://user:pass@host:587. Without it no mail
    // is sent: messages are kept in the outbox, and an email sign-up needs no
    // confirmed address.
    SMTP_URL: z.url().optional(),
    // sender address for transactional email
    EMAIL_FROM: z.email(),
    // signs and encrypts sessions and tokens: generate with `openssl rand -base64 32`
    BETTER_AUTH_SECRET: z.string().min(32),
    // Google sign-in exists only when both values are set
    GOOGLE_CLIENT_ID: z
      .string()
      .endsWith(".apps.googleusercontent.com")
      .optional(),
    GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
    // Stripe: a secret key (`sk_`) or a restricted key (`rk_`), and the
    // signing secret of the webhook endpoint
    STRIPE_SECRET_KEY: z.string().regex(/^[sr]k_/),
    STRIPE_WEBHOOK_SECRET: z.string().startsWith("whsec_"),
    // Leave unset to use Stripe. Set it to talk to a stand-in server instead
    // (the `stripe-mock` service in docker/compose.yaml, used by the tests).
    STRIPE_API_URL: z.url().optional(),
    // Product photos live in an S3 bucket. Leave the endpoint unset to use AWS;
    // set it to talk to an S3-compatible stand-in (the `storage` service in
    // docker/compose.yaml, used by the tests). Without keys, the SDK looks for
    // credentials the usual AWS way (an instance or task role).
    S3_BUCKET: z.string().min(3),
    S3_REGION: z.string().min(1),
    S3_ENDPOINT_URL: z.url().optional(),
    S3_ACCESS_KEY_ID: z.string().min(1).optional(),
    S3_SECRET_ACCESS_KEY: z.string().min(1).optional(),
    // Where browsers fetch the photos from. Defaults to the bucket's own address.
    S3_PUBLIC_URL: z.url().optional(),
    // The shopping assistant is off unless a provider is chosen. `google` also
    // needs the API key; `mock` answers with a fixed reply (tests and demos).
    AI_PROVIDER: z.enum(["google", "mock"]).optional(),
    AI_MODEL: z.string().min(1).optional(),
    GOOGLE_GENERATIVE_AI_API_KEY: z
      .string()
      .min(1)
      .optional(),
  },
  client: {
    NEXT_PUBLIC_APP_URL: z.url(),
    // Google Analytics measurement ID. Without it, no analytics code exists.
    NEXT_PUBLIC_GA_ID: z
      .string()
      .regex(/^G-[A-Z0-9]+$/)
      .optional(),
    // Visitor analytics (PostHog). Without the key, no analytics code exists.
    NEXT_PUBLIC_POSTHOG_KEY: z.string().min(1).optional(),
    // Where events are sent. Defaults to the EU cloud region.
    NEXT_PUBLIC_POSTHOG_HOST: z.url().optional(),
    // Set to 1 to record sessions, with all text and inputs masked.
    NEXT_PUBLIC_POSTHOG_REPLAY: z.enum(["1"]).optional(),
  },
  runtimeEnv: {
    DATABASE_URL: process.env.DATABASE_URL,
    SMTP_URL: process.env.SMTP_URL,
    EMAIL_FROM: process.env.EMAIL_FROM,
    BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
    GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
    STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
    STRIPE_WEBHOOK_SECRET:
      process.env.STRIPE_WEBHOOK_SECRET,
    STRIPE_API_URL: process.env.STRIPE_API_URL,
    S3_BUCKET: process.env.S3_BUCKET,
    S3_REGION: process.env.S3_REGION,
    S3_ENDPOINT_URL: process.env.S3_ENDPOINT_URL,
    S3_ACCESS_KEY_ID: process.env.S3_ACCESS_KEY_ID,
    S3_SECRET_ACCESS_KEY: process.env.S3_SECRET_ACCESS_KEY,
    S3_PUBLIC_URL: process.env.S3_PUBLIC_URL,
    AI_PROVIDER: process.env.AI_PROVIDER,
    AI_MODEL: process.env.AI_MODEL,
    GOOGLE_GENERATIVE_AI_API_KEY:
      process.env.GOOGLE_GENERATIVE_AI_API_KEY,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_GA_ID: process.env.NEXT_PUBLIC_GA_ID,
    NEXT_PUBLIC_POSTHOG_KEY:
      process.env.NEXT_PUBLIC_POSTHOG_KEY,
    NEXT_PUBLIC_POSTHOG_HOST:
      process.env.NEXT_PUBLIC_POSTHOG_HOST,
    NEXT_PUBLIC_POSTHOG_REPLAY:
      process.env.NEXT_PUBLIC_POSTHOG_REPLAY,
  },
  emptyStringAsUndefined: true,
})

import { execSync } from "node:child_process"

import { defineConfig, devices } from "@playwright/test"
import { config } from "dotenv"

// The test database, mail catcher and storage are the ones the other tests use.
config({ path: ".env.test", quiet: true })

const key = process.env.STRIPE_TEST_SECRET_KEY ?? ""
if (!/^[sr]k_test_/.test(key)) {
  throw new Error(
    "STRIPE_TEST_SECRET_KEY must be a Stripe test-mode key (sk_test_... or rk_test_...)"
  )
}

// The Stripe CLI forwards real events to the app and prints the secret that
// signs them; the app is started with that secret.
const stripeEnv = { ...process.env, STRIPE_API_KEY: key }
const webhookSecret = execSync(
  "stripe listen --print-secret",
  {
    env: stripeEnv,
    encoding: "utf8",
  }
).trim()

const port = 3200
const baseURL = `http://localhost:${port}`

export default defineConfig({
  testDir: "e2e/provider",
  globalSetup: "./e2e/provider/support/global-setup.ts",
  outputDir: ".reports/playwright/provider",
  // the tests share one Stripe account and one event stream
  workers: 1,
  reporter: "list",
  timeout: 120_000,
  use: { baseURL, trace: "retain-on-failure" },
  projects: [
    {
      name: "provider",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "pnpm build && pnpm start",
    url: `${baseURL}/api/health`,
    reuseExistingServer: false,
    timeout: 240_000,
    env: {
      ...(process.env as Record<string, string>),
      PORT: String(port),
      NEXT_PUBLIC_APP_URL: baseURL,
      NEXT_DIST_DIR: ".reports/next-provider",
      // Stripe itself, not the stand-in server
      STRIPE_API_URL: "",
      STRIPE_SECRET_KEY: key,
      STRIPE_WEBHOOK_SECRET: webhookSecret,
    },
  },
})

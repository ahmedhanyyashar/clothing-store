import { defineConfig, devices } from "@playwright/test"
import { config } from "dotenv"

// the same local test database and mail catcher the other tests use
config({ path: ".env.test", quiet: true })

// A port of its own, so a running dev server is never reused or disturbed.
const port = 3100
const baseURL = `http://localhost:${port}`

const SHOPPER_JOURNEYS =
  /(catalog|cart|checkout|auth)\.spec/

// The phone and second-browser runs of the shopper journeys cost memory and
// time, so they run in CI; locally add them with `E2E_ALL=1`.
const extraProjects =
  process.env.CI || process.env.E2E_ALL
    ? [
        {
          name: "mobile",
          testMatch: SHOPPER_JOURNEYS,
          use: { ...devices["Pixel 7"] },
        },
        {
          name: "firefox",
          testMatch: SHOPPER_JOURNEYS,
          use: { ...devices["Desktop Firefox"] },
        },
      ]
    : []

export default defineConfig({
  testDir: "e2e",
  // these need Stripe test mode: pnpm test:provider
  testIgnore: "**/provider/**",
  globalSetup: "./e2e/support/global-setup.ts",
  outputDir: ".reports/playwright/results",
  fullyParallel: true,
  // a browser each is heavy: four keep a laptop usable
  workers: process.env.CI ? 2 : 4,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI
    ? [
        ["github"],
        [
          "html",
          {
            outputFolder: ".reports/playwright/html",
            open: "never",
          },
        ],
      ]
    : "list",
  use: { baseURL, trace: "on-first-retry" },
  projects: [
    {
      name: "chromium",
      // these add and delete products, which the catalog tests count
      testIgnore: [
        /admin-products\.spec/,
        "**/provider/**",
      ],
      use: { ...devices["Desktop Chrome"] },
    },
    ...extraProjects,
    {
      // runs only when everything above has finished, so the catalog tests
      // never see a product that is not part of the sample catalog
      name: "catalog-writes",
      testMatch: /admin-products\.spec/,
      dependencies: [
        "chromium",
        ...extraProjects.map((p) => p.name),
      ],
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  // Tests run against the production build, which is what ships.
  webServer: {
    command: "pnpm build && pnpm start",
    url: `${baseURL}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
    env: {
      ...(process.env as Record<string, string>),
      PORT: String(port),
      NEXT_PUBLIC_APP_URL: baseURL,
      // a build directory of its own, so `pnpm dev` and this build can coexist
      NEXT_DIST_DIR: ".reports/next",
    },
  },
})

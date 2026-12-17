import { open } from "./support/flows"
import { expect, test } from "./support/test"

// the spec reads what the build was made with, not the app's validated env
/* eslint-disable no-restricted-syntax */
const CONFIGURED = Boolean(
  process.env.NEXT_PUBLIC_POSTHOG_KEY ||
  process.env.NEXT_PUBLIC_GA_ID
)
/* eslint-enable no-restricted-syntax */

// This needs a build made with no analytics at all:
// NEXT_PUBLIC_GA_ID="" NEXT_PUBLIC_POSTHOG_KEY=""
test.skip(
  CONFIGURED,
  "the build has an analytics key, so consent is asked"
)

test("with analytics not configured, no consent is asked and nothing is sent to an analytics service", async ({
  context,
  page,
}) => {
  await context.clearCookies()
  const outside: string[] = []
  page.on("request", (request) => {
    const url = new URL(request.url())
    if (url.hostname !== "localhost") outside.push(url.href)
  })

  await open(page, "/")
  await expect(
    page.getByRole("region", { name: "Cookie consent" })
  ).toHaveCount(0)
  await expect(
    page.getByRole("button", { name: "Cookie settings" })
  ).toHaveCount(0)
  await expect(
    page.locator('script[src*="googletagmanager.com"]')
  ).toHaveCount(0)

  await open(page, "/shop")
  await page.waitForTimeout(1000)
  expect(outside).toEqual([])
  expect(
    (await context.cookies()).map((c) => c.name)
  ).not.toContain("consent")
})

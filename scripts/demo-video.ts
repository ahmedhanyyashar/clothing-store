// pnpm demo:video
//
// Records the main shopper journey and one admin order as a video, from a
// running copy of the shop that has the demo data (`pnpm db:seed`). The shopper
// signs in with the demo button, opens a product, adds it to the cart and pays
// cash on delivery; the admin finds that order and confirms it. Playwright
// writes WebM: the file is saved in OUT_DIR (default docs/demo) as demo.webm,
// and docs/demo/demo.mp4 is that file re-encoded to H.264 with any encoder.
// BASE_URL says where the shop is (default http://localhost:3100).
import { mkdirSync, renameSync } from "node:fs"

import { chromium } from "@playwright/test"

const base = process.env.BASE_URL ?? "http://localhost:3100"
const out = process.env.OUT_DIR ?? "docs/demo"
mkdirSync(out, { recursive: true })

const size = { width: 1280, height: 720 }
const browser = await chromium.launch()
const context = await browser.newContext({
  viewport: size,
  recordVideo: { dir: out, size },
})
await context.addCookies([
  { name: "consent", value: "denied", url: base },
])
const page = await context.newPage()
// long enough on each screen to read it: the video runs about 70 seconds
const PACE = 2.5
const pause = (ms = 1500) => page.waitForTimeout(ms * PACE)

/** Waits until every image on the page has actually loaded. */
const imagesLoaded = () =>
  page.waitForFunction(() =>
    [...document.images].every(
      (i) => i.complete && i.naturalWidth > 0
    )
  )

async function go(path: string) {
  await page.goto(`${base}${path}`, {
    waitUntil: "networkidle",
  })
}

// the shopper
await go("/")
await imagesLoaded()
await pause(2500)
await go("/shop")
await imagesLoaded()
await pause(2000)
await page
  .getByRole("link", { name: /Classic White Tee/ })
  .first()
  .click()
await page.waitForURL(/\/products\//)
await page.waitForLoadState("networkidle")
await pause(2000)

// the cart and the account come from the demo shopper, so sign in first
await go("/sign-in")
await page
  .getByRole("button", { name: "Use the demo shopper" })
  .click()
await page.waitForURL(
  (url) => !/sign-in/.test(url.pathname)
)
await go("/shop")
await page
  .getByRole("link", { name: /Classic White Tee/ })
  .first()
  .click()
await page.waitForURL(/\/products\//)
await page.waitForLoadState("networkidle")
await page.getByText("M", { exact: true }).click()
await pause(1000)
await page
  .getByRole("button", { name: "Add to cart" })
  .click()
await page.getByText("Added to your cart.").waitFor()
await pause(1500)
await go("/cart")
await pause(2000)
await page.getByRole("link", { name: "Checkout" }).click()
await page.waitForURL(/\/checkout/)
await page
  .getByRole("radio", { name: /Cash on delivery/ })
  .check()
await pause(2000)
await page
  .getByRole("button", { name: "Place order" })
  .click()
await page.waitForURL(/\/account\/orders\/CS-[A-Z0-9]{8}/)
await page
  .getByText("Thank you, your order is placed.")
  .waitFor()
const number = new URL(page.url()).pathname
  .split("/")
  .pop()!
await pause(3000)

// the admin, in a fresh session
await context.clearCookies()
await context.addCookies([
  { name: "consent", value: "denied", url: base },
])
await go("/sign-in")
await page
  .getByRole("button", { name: "Use the demo admin" })
  .click()
await page.waitForURL(/\/admin/)
await page.waitForLoadState("networkidle")
await pause(2500)
await go("/admin/orders")
await pause(2000)
await page
  .getByRole("link", { name: number })
  .first()
  .click()
await page.waitForURL(new RegExp(`/admin/orders/${number}`))
await page.waitForLoadState("networkidle")
await pause(2500)
await page
  .getByRole("button", { name: "Confirm order" })
  .click()
await page
  .getByRole("button", { name: "Mark as shipped" })
  .waitFor()
await pause(3500)

const video = page.video()
await context.close()
await browser.close()
renameSync(await video!.path(), `${out}/demo.webm`)
console.log(`${out}/demo.webm (order ${number})`)

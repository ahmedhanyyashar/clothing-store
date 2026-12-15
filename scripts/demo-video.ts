// pnpm demo:video
//
// Records the main shopper journey and one admin order as a video, from a
// running copy of the shop that has the demo data (`pnpm db:seed`). The shopper
// signs in with the demo button, opens a product, adds it to the cart and pays
// cash on delivery; the admin finds that order and confirms it. The mouse is
// drawn and glides to each control, hovers a moment and then clicks, the way a
// person would. Playwright writes WebM: the file is saved in OUT_DIR (default
// docs/demo) as demo.webm, and docs/demo/demo.mp4 is that file re-encoded to
// H.264 with any encoder.
// BASE_URL says where the shop is (default http://localhost:3100).
import { mkdirSync, renameSync } from "node:fs"

import { chromium, type Locator } from "@playwright/test"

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

// The recording shows no mouse, so one is drawn: an arrow that follows the
// pointer, shrinks while a button is down and keeps its place between pages.
await context.addInitScript(() => {
  const cursor = document.createElement("div")
  cursor.style.cssText =
    "position:fixed;z-index:2147483647;pointer-events:none;left:0;top:0;width:24px;height:24px;transition:transform 80ms"
  cursor.innerHTML =
    '<svg width="24" height="24" viewBox="0 0 24 24"><path d="M3 2l15 9-6.5 1.6L8.5 19z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>'
  const place = (x: number, y: number) => {
    cursor.style.left = `${x}px`
    cursor.style.top = `${y}px`
  }
  const saved = sessionStorage.getItem("demo-cursor")
  if (saved) {
    const [x, y] = saved.split(",").map(Number)
    place(x, y)
  }
  addEventListener(
    "mousemove",
    (event) => {
      place(event.clientX, event.clientY)
      sessionStorage.setItem(
        "demo-cursor",
        `${event.clientX},${event.clientY}`
      )
    },
    true
  )
  addEventListener(
    "mousedown",
    () => (cursor.style.transform = "scale(0.8)"),
    true
  )
  addEventListener(
    "mouseup",
    () => (cursor.style.transform = ""),
    true
  )
  // the page may replace its document while it loads: keep the arrow in it
  setInterval(() => {
    if (!cursor.isConnected)
      document.documentElement.append(cursor)
  }, 100)
})

const page = await context.newPage()
// each screen stays long enough to take in
const PACE = 0.7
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

let at = { x: 640, y: 360 }

/** Glides the pointer to a control along a slight curve, then rests on it. */
async function moveTo(target: Locator) {
  // the control sits in the middle of the screen with room around it, never
  // against an edge, and the run fails when it still is not fully in view
  await target.evaluate((element) =>
    element.scrollIntoView({
      block: "center",
      inline: "center",
      behavior: "smooth",
    })
  )
  await pause(700)
  const box = (await target.boundingBox())!
  const margin = 24
  if (
    box.x < margin ||
    box.y < margin ||
    box.x + box.width > size.width - margin ||
    box.y + box.height > size.height - margin
  )
    throw new Error(
      `A control is cut off by the frame: ${JSON.stringify(box)}`
    )
  const to = {
    x: box.x + box.width / 2,
    y: box.y + box.height / 2,
  }
  const bend = {
    x: (at.x + to.x) / 2 + (to.y - at.y) * 0.12,
    y: (at.y + to.y) / 2 - (to.x - at.x) * 0.12,
  }
  await page.mouse.move(bend.x, bend.y, { steps: 12 })
  await page.mouse.move(to.x, to.y, { steps: 16 })
  at = to
  await pause(450)
}

/** Moves to a control, rests on it and clicks, as a person would. */
async function press(target: Locator) {
  await moveTo(target)
  await page.mouse.down()
  await pause(90)
  await page.mouse.up()
}

/** Scrolls down a little at a time and back up, so the page is seen. */
async function look() {
  for (let i = 0; i < 8; i += 1) {
    await page.mouse.wheel(0, 70)
    await pause(70)
  }
  await pause(500)
  for (let i = 0; i < 8; i += 1) {
    await page.mouse.wheel(0, -70)
    await pause(70)
  }
}

// the shopper
await go("/")
await imagesLoaded()
await page.mouse.move(at.x, at.y)
await pause(1200)
await look()
await pause(700)

// the cart and the account come from the demo shopper, so sign in first
await go("/sign-in")
await pause(1200)
await press(
  page.getByRole("button", { name: "Use the demo shopper" })
)
await page.waitForURL(
  (url) => !/sign-in/.test(url.pathname)
)
await go("/shop")
await imagesLoaded()
await pause(1000)
await press(
  page
    .getByRole("link", { name: /Classic White Tee/ })
    .first()
)
await page.waitForURL(/\/products\//)
await page.waitForLoadState("networkidle")
await pause(1300)
await press(page.getByText("M", { exact: true }))
await pause(700)
await press(
  page.getByRole("button", { name: "Add to cart" })
)
await page.getByText("Added to your cart.").waitFor()
await pause(1300)
await go("/cart")
await pause(1600)
await press(page.getByRole("link", { name: "Checkout" }))
await page.waitForURL(/\/checkout/)
await pause(1200)
await moveTo(
  page.getByRole("radio", { name: /Cash on delivery/ })
)
await page
  .getByRole("radio", { name: /Cash on delivery/ })
  .check()
await pause(1300)
await press(
  page.getByRole("button", { name: "Place order" })
)
await page.waitForURL(/\/account\/orders\/CS-[A-Z0-9]{8}/)
await page
  .getByText("Thank you, your order is placed.")
  .waitFor()
const number = new URL(page.url()).pathname
  .split("/")
  .pop()!
await pause(2200)

// the admin, in a fresh session
await context.clearCookies()
await context.addCookies([
  { name: "consent", value: "denied", url: base },
])
await go("/sign-in")
await pause(1200)
await press(
  page.getByRole("button", { name: "Use the demo admin" })
)
await page.waitForURL(/\/admin/)
await page.waitForLoadState("networkidle")
await pause(1800)
await go("/admin/orders")
await pause(1600)
await press(
  page.getByRole("link", { name: number }).first()
)
await page.waitForURL(new RegExp(`/admin/orders/${number}`))
await page.waitForLoadState("networkidle")
await pause(1800)
await press(
  page.getByRole("button", { name: "Confirm order" })
)
await page
  .getByRole("button", { name: "Mark as shipped" })
  .waitFor()
await pause(2500)

const video = page.video()
await context.close()
await browser.close()
renameSync(await video!.path(), `${out}/demo.webm`)
console.log(`${out}/demo.webm (order ${number})`)

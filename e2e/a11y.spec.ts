import AxeBuilder from "@axe-core/playwright"
import type { Page } from "@playwright/test"

import { createSignedInUser, open } from "./support/flows"
import { addToCart, openTee } from "./support/shop"
import { expect, test } from "./support/test"

/** Fails with the rule, the page's own words for the element, and where it is. */
async function expectNoViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags([
      "wcag2a",
      "wcag2aa",
      "wcag21a",
      "wcag21aa",
      "wcag22aa",
    ])
    .analyze()
  expect(
    violations.map((v) => ({
      rule: v.id,
      url: page.url(),
      nodes: v.nodes
        .map((n) => n.target.join(" "))
        .slice(0, 3),
    }))
  ).toEqual([])
}

const PUBLIC = [
  "/",
  "/shop",
  "/cart",
  "/sign-in",
  "/sign-up",
  "/about",
  "/contact",
  "/privacy",
  "/terms",
  "/cookies",
]
const ACCOUNT = ["/account", "/account/settings"]
const ADMIN = [
  "/admin",
  "/admin/orders",
  "/admin/products",
  "/admin/products/new",
  "/admin/audit",
]

// Every page in both themes. One test per page: the scans run side by side,
// and a failure names its page.
for (const scheme of ["light", "dark"] as const) {
  test.describe(`NFR-A11Y-01: ${scheme} theme`, () => {
    test.use({ colorScheme: scheme })

    for (const path of PUBLIC) {
      test(`${path} has no accessibility violations`, async ({
        page,
      }) => {
        await open(page, path)
        await expectNoViolations(page)
      })
    }

    test("a product page has no accessibility violations", async ({
      page,
    }) => {
      // reached the way a shopper reaches it
      await open(page, "/shop")
      await page
        .getByRole("link", { name: /Tee/ })
        .first()
        .click()
      await expect(
        page.getByRole("heading", { level: 1 })
      ).toBeVisible()
      await expectNoViolations(page)
    })

    test("the cookie banner has no accessibility violations", async ({
      page,
      context,
    }) => {
      await context.clearCookies()
      await open(page, "/")
      await expect(
        page.getByRole("region", { name: "Cookie consent" })
      ).toBeVisible()
      await expectNoViolations(page)
    })

    for (const path of ACCOUNT) {
      test(`${path} has no accessibility violations`, async ({
        page,
        account,
      }) => {
        await createSignedInUser(page, account)
        await open(page, path)
        await expectNoViolations(page)
      })
    }

    for (const path of ADMIN) {
      test(`${path} has no accessibility violations`, async ({
        page,
        account,
      }) => {
        await createSignedInUser(page, account, {
          admin: true,
        })
        await open(page, path)
        await expectNoViolations(page)
      })
    }
  })
}

test("NFR-A11Y-01: a message that appears (a toast) has no accessibility violations", async ({
  page,
}) => {
  await openTee(page)
  await addToCart(page, "M")
  // the toast fades in; a contrast check mid-fade reads washed-out colours
  await expect
    .poll(() =>
      page
        .locator("[data-sonner-toast]")
        .first()
        .evaluate((el) => getComputedStyle(el).opacity)
    )
    .toBe("1")

  await expectNoViolations(page)
})

test("NFR-A11Y-02: the first thing a keyboard reaches is a link past the header, and it works", async ({
  page,
}) => {
  await open(page, "/shop")

  await page.keyboard.press("Tab")
  const skip = page.getByRole("link", {
    name: "Skip to main content",
  })
  await expect(skip).toBeFocused()
  await expect(skip).toBeVisible()

  await page.keyboard.press("Enter")

  await expect(page).toHaveURL(/#main$/)
  await expect(page.locator("main")).toBeFocused()
})

test("NFR-A11Y-02: a shopper can pick a size and add to the cart with the keyboard alone", async ({
  page,
}) => {
  await openTee(page)

  const focusedName = () =>
    page.evaluate(() => {
      const el = document.activeElement
      return (
        el?.getAttribute("aria-label") ??
        (el as HTMLInputElement | null)?.labels?.[0]
          ?.textContent ??
        el?.textContent ??
        ""
      ).trim()
    })
  async function tabTo(match: RegExp) {
    for (let i = 0; i < 80; i += 1) {
      await page.keyboard.press("Tab")
      if (match.test(await focusedName())) return
    }
    throw new Error(`the keyboard never reached ${match}`)
  }

  await tabTo(/^S$/)
  await page.keyboard.press("Space")
  await tabTo(/^Add to cart$/)
  await page.keyboard.press("Enter")

  await expect(
    page.getByText("Added to your cart.")
  ).toBeVisible()
})

test("NFR-A11Y-02: people who ask for less motion get none", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await open(page, "/shop")

  const longest = await page.evaluate(() =>
    Math.max(
      ...[
        ...document.querySelectorAll("a, button, img, div"),
      ]
        .slice(0, 200)
        .flatMap((el) => {
          const style = getComputedStyle(el)
          return [
            style.transitionDuration,
            style.animationDuration,
          ].flatMap((value) =>
            value.split(",").map((part) => {
              const n = parseFloat(part)
              return part.trim().endsWith("ms")
                ? n / 1000
                : n
            })
          )
        })
    )
  )

  expect(longest).toBeLessThan(0.001)
})

test.describe("NFR-A11Y-01: a 320 pixel wide screen", () => {
  test.use({ viewport: { width: 320, height: 700 } })

  for (const path of [
    "/",
    "/shop",
    "/cart",
    "/sign-in",
    "/privacy",
  ]) {
    test(`${path} needs no sideways scrolling`, async ({
      page,
    }) => {
      await open(page, path)

      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth
      )

      expect(overflow).toBeLessThanOrEqual(0)
    })
  }
})

// Checks a running shop from the outside: the pages answer, the demo data is
// there, and the Stripe webhook route is reachable and refuses an unsigned call.
// Run after a deploy, and by hand against any address.
// Usage: node scripts/smoke.mjs <base-url>   (default: APP_URL)
const base = (
  process.argv[2] ??
  process.env.APP_URL ??
  ""
).replace(/\/$/, "")
if (!base) {
  console.error(
    "Give the shop address as an argument or in APP_URL."
  )
  process.exit(2)
}

const checks = []
const check = (name, ok, detail = "") =>
  checks.push({ name, ok, detail })

async function get(path, retries = 5) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetch(base + path, {
        signal: AbortSignal.timeout(30_000),
      })
      return {
        status: response.status,
        text: await response.text(),
      }
    } catch (error) {
      if (attempt >= retries)
        return { status: 0, text: String(error) }
      await new Promise((resolve) =>
        setTimeout(resolve, 10_000)
      )
    }
  }
}

for (const path of [
  "/api/ready",
  "/api/health",
  "/",
  "/shop",
  "/cart",
]) {
  const { status } = await get(path)
  check(
    `GET ${path} answers 200`,
    status === 200,
    `got ${status}`
  )
}

const home = await get("/")
check(
  "the shop lists products",
  /href="\/products\/[a-z0-9]+"/.test(home.text),
  "no product link on the home page"
)

const signIn = await get("/sign-in")
check(
  "the sign-in page offers the demo accounts",
  /demo shopper/i.test(signIn.text) &&
    /demo admin/i.test(signIn.text),
  "the demo buttons are missing (is the shop seeded?)"
)

try {
  const response = await fetch(
    `${base}/api/webhooks/stripe`,
    {
      method: "POST",
      body: "{}",
      signal: AbortSignal.timeout(30_000),
    }
  )
  check(
    "the Stripe webhook route refuses an unsigned call",
    response.status === 400,
    `got ${response.status}`
  )
} catch (error) {
  check(
    "the Stripe webhook route refuses an unsigned call",
    false,
    String(error)
  )
}

for (const { name, ok, detail } of checks) {
  console.log(
    `${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : ` (${detail})`}`
  )
}
process.exit(checks.every((c) => c.ok) ? 0 : 1)

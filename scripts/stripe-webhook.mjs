// Makes sure Stripe has a webhook endpoint for this shop, through the Stripe CLI
// that is signed in to the right account. It never changes an endpoint that
// exists: it reports it and stops. Only when there is none does it create one,
// and it hands the new signing secret straight to the stack config
// (`pulumi config set --secret stripeWebhookSecret`) without printing it. Stripe
// shows that secret only when the endpoint is created, so an existing endpoint
// cannot be checked against the stack's secret from here.
// Usage: node scripts/stripe-webhook.mjs <base-url>   (default: APP_URL)
import { execFileSync } from "node:child_process"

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
const url = `${base}/api/webhooks/stripe`
const EVENTS = [
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "checkout.session.expired",
]

const stripe = (...args) => {
  const out = execFileSync("stripe", args, {
    encoding: "utf8",
  })
  return JSON.parse(out.slice(out.indexOf("{")))
}

const existing = stripe(
  "webhook_endpoints",
  "list",
  "--limit",
  "100"
).data.find((endpoint) => endpoint.url === url)

if (existing) {
  const missing = EVENTS.filter(
    (e) => !existing.enabled_events.includes(e)
  )
  const problems = [
    existing.status !== "enabled" &&
      `it is ${existing.status}`,
    missing.length > 0 && `it lacks ${missing.join(", ")}`,
  ].filter(Boolean)
  if (problems.length > 0) {
    console.error(
      `${existing.id} exists for ${url} but ${problems.join(" and ")}.`
    )
    process.exit(1)
  }
  console.log(
    `${existing.id} already listens at ${url}; nothing changed.`
  )
  process.exit(0)
}

const infra = new URL("../infra", import.meta.url)

// The stack must be readable before an endpoint is created: Stripe shows the
// signing secret only once, so a failure to store it would lose it.
execFileSync(
  "pulumi",
  ["config", "get", "betterAuthSecret"],
  {
    cwd: infra,
    stdio: ["ignore", "ignore", "inherit"],
  }
)

const created = stripe(
  "webhook_endpoints",
  "create",
  "--url",
  url,
  ...EVENTS.flatMap((event) => ["--enabled-events", event])
)
try {
  execFileSync(
    "pulumi",
    ["config", "set", "--secret", "stripeWebhookSecret"],
    {
      cwd: infra,
      input: created.secret,
      stdio: ["pipe", "inherit", "inherit"],
    }
  )
} catch (error) {
  // an endpoint whose secret was not stored is useless: remove it
  stripe(
    "webhook_endpoints",
    "delete",
    created.id,
    "--confirm"
  )
  throw error
}
console.log(
  `${created.id} created for ${url} and its secret stored in the stack. Run pulumi up to apply it.`
)

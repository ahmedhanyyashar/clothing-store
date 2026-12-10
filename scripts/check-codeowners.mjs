// Fails when .github/CODEOWNERS does not name an owner for each part of the
// code where a mistake costs money, exposes data or cannot be undone, or names
// a path that no longer exists (a moved folder would silently drop its
// review). Usage: node scripts/check-codeowners.mjs
import { existsSync, readFileSync } from "node:fs"

const required = [
  "/src/features/auth/",
  "/src/features/payments/",
  "/src/features/orders/",
  "/src/features/account/",
  "/src/features/admin/",
  "/src/proxy.ts",
  "/src/lib/csp.ts",
  "/prisma/",
  "/infra/",
  "/.github/",
]

const owned = new Map()
readFileSync(".github/CODEOWNERS", "utf8")
  .split(/\r?\n/)
  .forEach((line) => {
    const [path, ...owners] = line.trim().split(/\s+/)
    if (!path || path.startsWith("#")) return
    owned.set(path, owners)
  })

let failed = false
for (const path of required) {
  const owners = owned.get(path)
  if (!owners || !owners.every((o) => o.startsWith("@"))) {
    console.error(`CODEOWNERS has no owner for ${path}`)
    failed = true
  }
}
for (const path of owned.keys()) {
  if (!existsSync(path.slice(1))) {
    console.error(
      `CODEOWNERS names ${path}, which does not exist`
    )
    failed = true
  }
}
process.exit(failed ? 1 : 0)

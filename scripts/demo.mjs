// `pnpm demo`: starts the local services, applies the migrations, loads the
// demo data into an empty shop and runs the app. Safe to run again: data that
// is there is kept. Ctrl+C stops the app; `pnpm compose:down` stops the
// containers.
import { spawn, spawnSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

process.chdir(fileURLToPath(new URL("..", import.meta.url)))

function run(command) {
  const { status } = spawnSync(command, {
    shell: true,
    stdio: "inherit",
  })
  if (status !== 0) process.exit(status ?? 1)
}

// a first run gets a .env from the template; one that exists is left alone
try {
  const settings = readFileSync(".env.example", "utf8")
    .replace(
      "replace-with-output-of-openssl-rand-base64-32",
      randomBytes(32).toString("base64")
    )
    // the placeholders would show a Google button that cannot work
    .replace(/^GOOGLE_CLIENT_(ID|SECRET)=.*\r?\n/gm, "")
  writeFileSync(".env", settings, { flag: "wx" })
  console.log("Created .env from .env.example.")
} catch (error) {
  if (error.code !== "EEXIST") throw error
}

run("pnpm compose")
run("pnpm storage:setup")
run("pnpm db:generate")
run("pnpm db:deploy")
run(
  "pnpm exec tsx --env-file-if-exists=.env prisma/seed.ts --if-empty"
)

console.log(`
Shop      http://localhost:3000
Sign in   http://localhost:3000/sign-in  (one button per role)
Mail      http://localhost:8025

Shopper   demo@clothing-store.example        demo-password
Admin     demo-admin@clothing-store.example  demo-password

Ctrl+C stops the app; pnpm compose:down stops the containers.
`)

// Ctrl+C reaches the app too; wait for it to close before leaving
process.on("SIGINT", () => {})
// A fixed port: the addresses above and the app's own links depend on it. Run
// by node itself: through `pnpm` on Windows, Ctrl+C would leave cmd.exe asking
// "Terminate batch job?"
spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "dev",
    "--port",
    "3000",
  ],
  { stdio: "inherit" }
).on("exit", (code) => process.exit(code ?? 0))

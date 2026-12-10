// Fails when an image reference names no @sha256: digest. It reads the FROM
// lines of Dockerfiles and the `image:` lines of Compose, workflow and
// infrastructure files. A FROM that names an earlier stage (or `scratch`) is
// not an image pull and is skipped; so is an `image:` built from a template
// string (`${...}`), which is this project's own image in its own registry,
// pushed by the deploy after the stack exists.
// Usage: node scripts/check-image-pins.mjs [file-or-folder...]
import {
  readdirSync,
  readFileSync,
  statSync,
} from "node:fs"
import { join } from "node:path"

const DEFAULTS = [
  "Dockerfile",
  "docker/compose.yaml",
  ".github/workflows",
  "infra",
]
const SKIP_DIRS = new Set([
  "node_modules",
  ".pulumi",
  "bin",
])
const PINNED = /@sha256:[0-9a-f]{64}$/

function expand(path) {
  if (!statSync(path).isDirectory()) return [path]
  return readdirSync(path).flatMap((name) =>
    SKIP_DIRS.has(name) ? [] : expand(join(path, name))
  )
}

const args = process.argv.slice(2)
const files = (args.length ? args : DEFAULTS)
  .flatMap(expand)
  .filter((f) =>
    /(^|[\\/])Dockerfile[^\\/]*$|\.(ya?ml|ts)$/.test(f)
  )
  .filter((f) => !/Pulumi[^\\/]*\.ya?ml$/.test(f))

let failed = false
const fail = (file, line, image) => {
  console.error(
    `${file}:${line}: ${image} has no @sha256:<digest>`
  )
  failed = true
}

for (const file of files) {
  const stages = new Set()
  readFileSync(file, "utf8")
    .split(/\r?\n/)
    .forEach((line, i) => {
      const from = line.match(
        /^\s*FROM\s+(?:--\S+\s+)*(\S+)(?:\s+AS\s+(\S+))?/i
      )
      if (from) {
        const [, image, stage] = from
        if (stage) stages.add(stage.toLowerCase())
        if (
          image.toLowerCase() === "scratch" ||
          stages.has(image.toLowerCase())
        )
          return
        if (!PINNED.test(image))
          fail(file, i + 1, `FROM ${image}`)
        return
      }
      if (line.includes("${")) return
      const ref = line.match(
        /^\s*image:\s*["']?([^\s"'#]+)/
      )
      if (ref && !PINNED.test(ref[1]))
        fail(file, i + 1, `image ${ref[1]}`)
    })
}
process.exit(failed ? 1 : 0)

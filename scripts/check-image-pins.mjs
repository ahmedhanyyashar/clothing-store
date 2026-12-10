// Fails when a FROM line in a Dockerfile names an image without a @sha256:
// digest. A FROM that names an earlier stage (or `scratch`) is not an image
// pull and is skipped. Usage: node scripts/check-image-pins.mjs [Dockerfile...]
import { readFileSync } from "node:fs"

const files = process.argv.slice(2)
if (files.length === 0) files.push("Dockerfile")

let failed = false
for (const file of files) {
  const stages = new Set()
  readFileSync(file, "utf8")
    .split(/\r?\n/)
    .forEach((line, i) => {
      const m = line.match(
        /^\s*FROM\s+(?:--\S+\s+)*(\S+)(?:\s+AS\s+(\S+))?/i
      )
      if (!m) return
      const [, image, stage] = m
      if (stage) stages.add(stage.toLowerCase())
      if (
        image.toLowerCase() === "scratch" ||
        stages.has(image.toLowerCase())
      )
        return
      if (!/@sha256:[0-9a-f]{64}$/.test(image)) {
        console.error(
          `${file}:${i + 1}: FROM ${image} has no @sha256:<digest>`
        )
        failed = true
      }
    })
}
process.exit(failed ? 1 : 0)

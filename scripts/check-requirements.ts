// pnpm check:requirements [--write-baseline]
//
// Every must-have requirement in docs/requirements.md needs a test whose title
// names it (for example "REQ-CART-03: ..."). Requirements without one are
// listed in scripts/requirements-baseline.json; the list may only shrink.
// Fails when a test names an ID that does not exist, when a must-have
// requirement has no test and is not in the list, or when a listed one has
// gained a test and must be taken off it.
import {
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs"
import { join } from "node:path"

const BASELINE = "scripts/requirements-baseline.json"
const ID = /\b(?:REQ|NFR)-[A-Z0-9]+-\d+\b/g

const requirements = new Map<string, "M" | "S">()
for (const [, id, priority] of readFileSync(
  "docs/requirements.md",
  "utf8"
).matchAll(/\*\*((?:REQ|NFR)-[A-Z0-9]+-\d+) \((M|S)\)/g)) {
  requirements.set(id, priority as "M" | "S")
}

function testFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(
    (entry) => {
      const path = join(dir, entry.name)
      if (entry.isDirectory())
        return entry.name === "generated"
          ? []
          : testFiles(path)
      return /\.(test\.tsx?|spec\.ts)$/.test(entry.name)
        ? [path]
        : []
    }
  )
}

// a test title is the first string after it( test( or describe(
const TITLE =
  /\b(?:it|test|describe)(?:\.\w+)*\(\s*(["'`])([^"'`]*)/g
const covered = new Set<string>()
const unknown = new Set<string>()
for (const file of [
  ...testFiles("src"),
  ...testFiles("e2e"),
]) {
  for (const [, , title] of readFileSync(
    file,
    "utf8"
  ).matchAll(TITLE)) {
    for (const id of title.match(ID) ?? []) {
      if (requirements.has(id)) covered.add(id)
      else unknown.add(`${id} in ${file}`)
    }
  }
}

const mustHave = [...requirements]
  .filter(([, p]) => p === "M")
  .map(([id]) => id)
const uncovered = mustHave.filter((id) => !covered.has(id))

if (process.argv.includes("--write-baseline")) {
  writeFileSync(
    BASELINE,
    `${JSON.stringify(uncovered, null, 2)}\n`
  )
  console.log(
    `Baseline written: ${uncovered.length} requirements without a test.`
  )
  process.exit(0)
}

const baseline = new Set<string>(
  JSON.parse(readFileSync(BASELINE, "utf8"))
)
const missing = uncovered.filter((id) => !baseline.has(id))
const stale = [...baseline].filter(
  (id) => !uncovered.includes(id)
)

console.log(
  `${mustHave.length - uncovered.length} of ${mustHave.length} must-have requirements have a test.`
)
for (const [label, ids] of [
  ["Tests name an unknown requirement", [...unknown]],
  ["Must-have requirements without a test", missing],
  ["Covered now: remove from the baseline", stale],
] as const) {
  if (ids.length > 0) {
    console.error(`${label}:\n  ${ids.join("\n  ")}`)
    process.exitCode = 1
  }
}

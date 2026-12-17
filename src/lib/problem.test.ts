import {
  readdirSync,
  readFileSync,
  statSync,
} from "node:fs"
import { join } from "node:path"

import { describe, expect, it } from "vitest"

import { problemResponse } from "./problem"

describe("problemResponse", () => {
  it("answers with a problem document", async () => {
    const response = problemResponse(429, "Slow down.", {
      "retry-after": "5",
    })

    expect(response.status).toBe(429)
    expect(response.headers.get("content-type")).toBe(
      "application/problem+json"
    )
    expect(response.headers.get("retry-after")).toBe("5")
    expect(await response.json()).toEqual({
      type: "about:blank",
      title: "Too Many Requests",
      status: 429,
      detail: "Slow down.",
    })
  })

  it("leaves out detail when none is given", async () => {
    expect(await problemResponse(404).json()).toEqual({
      type: "about:blank",
      title: "Not Found",
      status: 404,
    })
  })
})

function routeFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory())
      return routeFiles(path)
    return name === "route.ts" ? [path] : []
  })
}

// the chat handler is called by the chat route and answers for it
const handlers = [
  ...routeFiles("src/app/api"),
  "src/features/assistant/chat.ts",
]

describe("route handlers", () => {
  it("send every error status through problemResponse", () => {
    const offenders = handlers.filter((file) =>
      /status:\s*[^,}\n]*\b[45]\d\d\b/.test(
        readFileSync(file, "utf8")
      )
    )

    expect(offenders).toEqual([])
  })

  it("finds the route files", () => {
    expect(handlers.length).toBeGreaterThan(8)
  })
})

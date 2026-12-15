import { readFileSync } from "node:fs"

import { afterEach, describe, expect, it, vi } from "vitest"

// The requirements below are met by configuration in the repository (the
// pipelines, the infrastructure code, the browser projects), not by
// application code, so these tests read that configuration.
function read(path: string) {
  return readFileSync(path, "utf8")
}

describe("delivery and infrastructure configuration", () => {
  it("CI runs Lighthouse with budgets for performance, accessibility, best practices and SEO", () => {
    const budgets = JSON.parse(read("lighthouserc.json")).ci
      .assert.assertions as Record<string, unknown>

    expect(Object.keys(budgets)).toEqual(
      expect.arrayContaining([
        "categories:performance",
        "categories:accessibility",
        "categories:best-practices",
        "categories:seo",
      ])
    )
    expect(read(".github/workflows/ci.yml")).toContain(
      "pnpm exec lhci autorun"
    )
  })

  it("the deploy migrates before the new version starts, leaves the running version alone when a migration fails and checks the live site", () => {
    const deploy = read(".github/workflows/deploy.yml")
    const script = read("infra/server/shop.sh")
    const migrate = script.indexOf(
      'docker run --rm --network "$NETWORK"'
    )
    const restart = script.indexOf(
      "    app\n    docker image prune"
    )

    expect(migrate).toBeGreaterThan(-1)
    expect(script).toContain(
      "if it fails the running version is left alone"
    )
    expect(deploy).toContain("/opt/shop/shop.sh deploy")
    expect(deploy).toContain("node scripts/smoke.mjs")
    expect(deploy).toContain("payments-check.mjs")
    expect(read("Dockerfile")).toContain(
      "payments-check.mjs"
    )
    expect(read("scripts/smoke.mjs")).toContain(
      "/api/ready"
    )
    expect(read("Dockerfile")).toContain(
      'CMD ["./node_modules/.bin/prisma", "migrate", "deploy"]'
    )
    expect(restart).toBeGreaterThan(migrate)
    expect(script).toMatch(/^set -[a-z]*e/m)
  })

  it("the system is defined in code and the server accepts traffic only from CloudFront", () => {
    const groups = read("infra/network/security-groups.ts")

    expect(groups).toContain("prefixListIds")
    expect(groups).toContain("HTTP from CloudFront only")
    // the database is a container on the server: no group opens its port
    expect(groups).not.toContain("5432")
    // no SSH: the server is reached through Systems Manager
    expect(groups).not.toContain("fromPort: 22")
    expect(read("infra/compute/server.ts")).toContain(
      "encrypted: true"
    )
    expect(read("infra/edge/site.ts")).toContain(
      'viewerProtocolPolicy: "redirect-to-https"'
    )
  })

  it("the runbook says how to back up and restore the database", () => {
    const runbook = read("docs/runbooks.md")
    expect(runbook).toContain(
      "## Back up and restore the database"
    )
    expect(runbook).toContain("aws ec2 create-snapshot")
    expect(runbook).toContain("pg_restore")
    expect(runbook).toContain("### Restore drill")
  })

  it("dependencies are updated on a schedule", () => {
    const dependabot = read(".github/dependabot.yml")

    expect(dependabot).toMatch(
      /package-ecosystem: npm\s+directory: \/\s+schedule:\s+interval: weekly/
    )
    expect(dependabot).toMatch(
      /package-ecosystem: github-actions\s+directory: \/\s+schedule:\s+interval: weekly/
    )
  })

  it("dependencies are audited for known vulnerabilities", () => {
    const pipelines = [
      ".github/workflows/ci.yml",
      ".github/workflows/security.yml",
    ]
      .map(read)
      .join("\n")

    expect(pipelines).toMatch(
      /pnpm audit|dependency-review-action/
    )
  })
})

describe("browser coverage of the automated runs", () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  async function projectsIn(env: Record<string, string>) {
    vi.resetModules()
    for (const [key, value] of Object.entries(env))
      vi.stubEnv(key, value)
    const { default: config } =
      await import("../../playwright.config")
    return config.projects ?? []
  }

  it("CI runs the shopper journeys on desktop Chromium, a phone viewport and Firefox", async () => {
    const projects = await projectsIn({ CI: "1" })
    const names = projects.map((project) => project.name)

    expect(names).toEqual(
      expect.arrayContaining([
        "chromium",
        "mobile",
        "firefox",
      ])
    )
    const mobile = projects.find((p) => p.name === "mobile")
    const firefox = projects.find(
      (p) => p.name === "firefox"
    )
    expect(mobile?.use?.isMobile).toBe(true)
    expect(firefox?.use?.defaultBrowserType).toBe("firefox")
    for (const journey of [
      "catalog",
      "cart",
      "checkout",
      "auth",
    ])
      expect(String(mobile?.testMatch)).toContain(journey)
  })
})

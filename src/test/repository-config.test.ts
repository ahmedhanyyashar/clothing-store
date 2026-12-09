import { readFileSync } from "node:fs"

import { afterEach, describe, expect, it, vi } from "vitest"

// The requirements below are met by configuration in the repository (the
// pipelines, the infrastructure code, the browser projects), not by
// application code, so these tests read that configuration.
function read(path: string) {
  return readFileSync(path, "utf8")
}

describe("delivery and infrastructure configuration", () => {
  it("NFR-PERF-01: CI runs Lighthouse with budgets for performance, accessibility, best practices and SEO", () => {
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

  it("NFR-REL-04: the deploy runs migrations before the new version, fails on a failed migration and rolls an unhealthy version back", () => {
    const deploy = read(".github/workflows/deploy.yml")
    const migrate = deploy.indexOf("Migrate the database")
    const roll = deploy.indexOf(
      "Roll the service onto the new image"
    )

    expect(migrate).toBeGreaterThan(-1)
    expect(roll).toBeGreaterThan(migrate)
    expect(deploy).toContain(
      "Migration failed with exit code"
    )
    expect(read("Dockerfile")).toContain(
      'CMD ["./node_modules/.bin/prisma", "migrate", "deploy"]'
    )
    expect(read("infra/compute/service.ts")).toMatch(
      /deploymentCircuitBreaker:\s*{\s*enable: true,\s*rollback: true/
    )
  })

  it("NFR-OPS-03: the system is defined in code and each tier accepts traffic only from the tier in front of it", () => {
    const groups = read("infra/network/security-groups.ts")

    // the load balancer: CloudFront's addresses only
    expect(groups).toContain(
      "com.amazonaws.global.cloudfront.origin-facing"
    )
    // the app: the load balancer only
    expect(groups).toMatch(
      /fromPort: 3000,\s*toPort: 3000,\s*securityGroups: \[albSecurityGroup\.id\]/
    )
    // the database: the app only
    expect(groups).toMatch(
      /fromPort: 5432,\s*toPort: 5432,\s*securityGroups: \[appSecurityGroup\.id\]/
    )
    expect(groups).not.toMatch(
      /5432[^}]*cidrBlocks|cidrBlocks[^}]*5432/
    )

    const database = read("infra/data/database.ts")
    expect(database).toContain("publiclyAccessible: false")
    expect(database).toContain(
      "subnetIds: vpc.isolatedSubnetIds"
    )
    expect(read("infra/edge/site.ts")).toContain(
      'viewerProtocolPolicy: "redirect-to-https"'
    )
  })

  it("NFR-OPS-04: backups are kept and the runbook says how to restore from them", () => {
    const retention = /backupRetentionPeriod: (\d+)/.exec(
      read("infra/data/database.ts")
    )
    expect(Number(retention?.[1])).toBeGreaterThanOrEqual(7)

    const runbook = read("docs/runbooks.md")
    expect(runbook).toContain("## Restore the database")
    expect(runbook).toContain(
      "aws rds restore-db-instance-to-point-in-time"
    )
    // that a restore has been performed is recorded by hand: the release
    // checklist asks for one before a release
    expect(runbook).toContain(
      "A restore into a new instance succeeds"
    )
  })

  it("NFR-OPS-05: dependencies are updated on a schedule", () => {
    const dependabot = read(".github/dependabot.yml")

    expect(dependabot).toMatch(
      /package-ecosystem: npm\s+directory: \/\s+schedule:\s+interval: weekly/
    )
    expect(dependabot).toMatch(
      /package-ecosystem: github-actions\s+directory: \/\s+schedule:\s+interval: weekly/
    )
  })

  // FINDING: nothing in the pipelines audits dependencies for known
  // vulnerabilities (no `pnpm audit`, no dependency-review step; CodeQL scans
  // the application's own code and trufflehog scans for secrets). This test
  // is expected to fail until such a check exists; when it is added,
  // `it.fails` reports it so the marker is removed.
  it.fails(
    "NFR-OPS-05: dependencies are audited for known vulnerabilities",
    () => {
      const pipelines = [
        ".github/workflows/ci.yml",
        ".github/workflows/security.yml",
      ]
        .map(read)
        .join("\n")

      expect(pipelines).toMatch(
        /pnpm audit|dependency-review-action/
      )
    }
  )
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

  it("NFR-COMP-01: CI runs the shopper journeys on desktop Chromium, a phone viewport and Firefox", async () => {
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

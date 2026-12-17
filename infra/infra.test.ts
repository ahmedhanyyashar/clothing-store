import * as fs from "node:fs"
import * as path from "node:path"

import * as pulumi from "@pulumi/pulumi"
import { beforeAll, describe, expect, it } from "vitest"

// Runs the whole Pulumi program against mocks: nothing is created and no AWS
// account is touched. What it checks is what the program would ask AWS for.
type Recorded = {
  type: string
  name: string
  inputs: Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
}
const recorded: Recorded[] = []

function all(type: string) {
  return recorded.filter((r) => r.type === type)
}
function one(type: string, name: string) {
  const found = recorded.find(
    (r) => r.type === type && r.name === name
  )
  if (!found) throw new Error(`no ${type} named ${name}`)
  return found.inputs
}

beforeAll(async () => {
  await pulumi.runtime.setMocks(
    {
      newResource: (args) => {
        recorded.push({
          type: args.type,
          name: args.name,
          inputs: args.inputs,
        })
        return {
          id: `${args.name}-id`,
          state: {
            ...args.inputs,
            arn: `arn:aws:mock:::${args.name}`,
            name: args.inputs.name ?? args.name,
            bucket: args.inputs.bucket ?? args.name,
            repositoryUrl: `123.dkr.ecr.eu-west-1.amazonaws.com/${args.name}`,
            url: `123.dkr.ecr.eu-west-1.amazonaws.com/${args.name}`,
            domainName: "dmock.cloudfront.net",
          },
        }
      },
      call: (args) => {
        if (args.token.endsWith("getManagedPrefixList"))
          return { id: "pl-cloudfront" }
        if (args.token.endsWith("getParameter"))
          return { value: "ami-mock" }
        if (args.token.endsWith("getPolicyDocument"))
          return { json: "{}" }
        return args.inputs
      },
    },
    "clothing-store-infra",
    "test",
    false
  )
  pulumi.runtime.setAllConfig(
    {
      "clothing-store-infra:environment": "test",
      "clothing-store-infra:githubRepo": "owner/repo",
      "clothing-store-infra:emailFrom": "shop@example.com",
      "clothing-store-infra:alertEmail": "ops@example.com",
      "clothing-store-infra:betterAuthSecret": "x",
      "clothing-store-infra:stripeSecretKey": "x",
      "clothing-store-infra:stripeWebhookSecret": "x",
      "aws:region": "eu-west-1",
    },
    [
      "clothing-store-infra:betterAuthSecret",
      "clothing-store-infra:stripeSecretKey",
      "clothing-store-infra:stripeWebhookSecret",
    ]
  )
  await import("./index")
  // let every output settle before the assertions read the records
  await new Promise((resolve) => setTimeout(resolve, 200))
})

describe("server network", () => {
  it("accepts web traffic only from the CDN's address list", () => {
    const { ingress } = one(
      "aws:ec2/securityGroup:SecurityGroup",
      "server"
    )
    expect(ingress).toHaveLength(1)
    expect(ingress[0]).toMatchObject({
      fromPort: 80,
      toPort: 80,
      prefixListIds: ["pl-cloudfront"],
    })
    expect(ingress[0].cidrBlocks).toBeUndefined()
    expect(ingress[0].ipv6CidrBlocks).toBeUndefined()
  })

  it("opens no database port and no SSH port, to anyone", () => {
    const ports = all(
      "aws:ec2/securityGroup:SecurityGroup"
    ).flatMap((g) => g.inputs.ingress ?? [])
    for (const rule of ports) {
      expect(rule.fromPort).not.toBe(5432)
      expect(rule.toPort).not.toBe(5432)
      expect(rule.fromPort).not.toBe(22)
    }
    expect(
      all("aws:ec2/securityGroupRule:SecurityGroupRule")
    ).toEqual([])
    expect(
      all(
        "aws:vpc/securityGroupIngressRule:SecurityGroupIngressRule"
      )
    ).toEqual([])
  })

  it("does not publish the database container's port", () => {
    const script = fs.readFileSync(
      path.join(__dirname, "server", "shop.sh"),
      "utf8"
    )
    const database = /database\(\) \{[\s\S]*?\n\}/.exec(
      script
    )?.[0]
    expect(database).toBeDefined()
    // `mkdir -p` makes a folder; `docker run -p` would publish a port
    const run = database!.replace(/mkdir -p/g, "")
    expect(run).not.toMatch(/\s-p\s|--publish/)
  })
})

describe("server disk and snapshots", () => {
  it("encrypts the server's disk", () => {
    const server = one(
      "aws:ec2/instance:Instance",
      "server"
    )
    expect(server.rootBlockDevice.encrypted).toBe(true)
  })

  it("takes a daily snapshot of that disk, kept seven days", () => {
    const server = one(
      "aws:ec2/instance:Instance",
      "server"
    )
    const policy = one(
      "aws:dlm/lifecyclePolicy:LifecyclePolicy",
      "daily-snapshots"
    )
    expect(policy.state).toBe("ENABLED")
    // the provider accepts only letters, digits, spaces and _ - . , in descriptions
    expect(policy.description).toMatch(
      /^[0-9A-Za-z _\-.,]{1,500}$/
    )
    const details = policy.policyDetails
    expect(details.resourceTypes).toEqual(["VOLUME"])
    // the policy finds the disk by a tag the server's volume carries
    for (const [key, value] of Object.entries(
      details.targetTags
    ))
      expect(server.volumeTags[key]).toBe(value)
    const [schedule] = details.schedules
    expect(schedule.createRule).toMatchObject({
      interval: 24,
      intervalUnit: "HOURS",
    })
    expect(schedule.retainRule.count).toBe(7)
  })
})

describe("alarms", () => {
  it("raises an alarm when the upkeep timer reports nothing", () => {
    const alarm = one(
      "aws:cloudwatch/metricAlarm:MetricAlarm",
      "upkeep-timer"
    )
    expect(alarm.metricName).toBe("UpkeepSucceeded")
    expect(alarm.comparisonOperator).toBe(
      "LessThanThreshold"
    )
    expect(alarm.treatMissingData).toBe("breaching")
    expect(alarm.alarmActions).toHaveLength(1)
  })

  it("emails on payment, webhook, refund and email failures", () => {
    for (const name of [
      "payment-mismatch",
      "webhook-failed",
      "refund-failed",
      "email-gave-up",
    ]) {
      const alarm = one(
        "aws:cloudwatch/metricAlarm:MetricAlarm",
        name
      )
      expect(alarm.alarmActions).toHaveLength(1)
      expect(alarm.metricName).toBe(name)
      const filter = one(
        "aws:cloudwatch/logMetricFilter:LogMetricFilter",
        name
      )
      expect(filter.pattern).toContain("$.message")
    }
  })

  it("emails when more than 20 sign-ins fail in ten minutes", () => {
    const alarm = one(
      "aws:cloudwatch/metricAlarm:MetricAlarm",
      "sign-in-failed"
    )
    expect(alarm.period).toBe(600)
    expect(alarm.statistic).toBe("Sum")
    expect(alarm.threshold).toBe(20)
    expect(alarm.comparisonOperator).toBe(
      "GreaterThanThreshold"
    )
    expect(alarm.alarmActions).toHaveLength(1)
    const filter = one(
      "aws:cloudwatch/logMetricFilter:LogMetricFilter",
      "sign-in-failed"
    )
    expect(filter.pattern).toContain("sign-in failed")
  })
})

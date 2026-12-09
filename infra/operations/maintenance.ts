import * as aws from "@pulumi/aws"
import * as pulumi from "@pulumi/pulumi"

import { appTaskRole, executionRole } from "../access/roles"
import { cluster } from "../compute/registry"
import { service } from "../compute/service"
import { nameOf, restoreSampleData, tags } from "../config"
import { appSecurityGroup } from "../network/security-groups"
import { vpc } from "../network/vpc"

// Runs the app's own image as a one-off task on a schedule, with a different
// command, so the upkeep has the database address and every secret it needs and
// reaches the database from inside the network.
const schedulerRole = new aws.iam.Role("scheduler", {
  name: nameOf("scheduler"),
  assumeRolePolicy: JSON.stringify({
    Version: "2012-10-17",
    Statement: [
      {
        Effect: "Allow",
        Principal: { Service: "scheduler.amazonaws.com" },
        Action: "sts:AssumeRole",
      },
    ],
  }),
  tags,
})

// The task definition without a revision means "the newest active one", which
// is the revision the deploy workflow last registered, so the upkeep always
// runs the image that is live.
const family = service.taskDefinition.apply(
  (definition) => definition!.family
)
const accountId = aws.getCallerIdentityOutput().accountId
const region = aws.getRegionOutput().region
const taskDefinitionFamilyArn = pulumi.interpolate`arn:aws:ecs:${region}:${accountId}:task-definition/${family}`

new aws.iam.RolePolicy("scheduler", {
  role: schedulerRole.id,
  policy: pulumi
    .all([
      taskDefinitionFamilyArn,
      executionRole.arn,
      appTaskRole.arn,
    ])
    .apply(([definition, execution, task]) =>
      JSON.stringify({
        Version: "2012-10-17",
        Statement: [
          {
            Effect: "Allow",
            Action: "ecs:RunTask",
            Resource: `${definition}:*`,
          },
          {
            Effect: "Allow",
            Action: "iam:PassRole",
            Resource: [execution, task],
          },
        ],
      })
    ),
})

function schedule(
  name: string,
  expression: string,
  command: string[]
) {
  new aws.scheduler.Schedule(name, {
    name: nameOf(name),
    scheduleExpression: expression,
    flexibleTimeWindow: { mode: "OFF" },
    target: {
      arn: cluster.arn,
      roleArn: schedulerRole.arn,
      input: JSON.stringify({
        containerOverrides: [{ name: "app", command }],
      }),
      ecsParameters: {
        taskDefinitionArn: taskDefinitionFamilyArn,
        launchType: "FARGATE",
        networkConfiguration: {
          subnets: vpc.privateSubnetIds,
          securityGroups: [appSecurityGroup.id],
          assignPublicIp: false,
        },
      },
      retryPolicy: { maximumRetryAttempts: 0 },
    },
  })
}

// settles card orders whose payment events never arrived, retries unsent
// email, sweeps unused photos and deletes stale rows
schedule("maintenance", "rate(30 minutes)", [
  "node",
  "maintenance.mjs",
])

// Puts the sample shop back as the seed defines it. It replaces every product,
// so it runs only for a stack that is a demonstration (see config.ts).
if (restoreSampleData) {
  schedule("restore-sample-data", "cron(0 3 * * ? *)", [
    "node",
    "seed.mjs",
  ])
}

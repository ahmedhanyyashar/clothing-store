import * as aws from "@pulumi/aws"

import { cluster } from "../compute/registry"
import { service } from "../compute/service"
import {
  alertEmail,
  environment,
  nameOf,
  tags,
} from "../config"

// One topic for everything that needs a person. Each alert below is an email
// to alertEmail, and each has a runbook in docs/runbooks.md.
export const alerts = new aws.sns.Topic("alerts", {
  name: nameOf("alerts"),
  tags,
})

new aws.sns.TopicSubscription("alerts-email", {
  topic: alerts.arn,
  protocol: "email",
  endpoint: alertEmail,
})

const appLogGroup = `/ecs/clothing-store-app-${environment}`

/**
 * An alarm on lines of the app's JSON log. `pattern` is a CloudWatch filter on
 * the line's fields; the alarm fires when any line matches within five minutes.
 */
function alertOnLog(name: string, pattern: string) {
  const filter = new aws.cloudwatch.LogMetricFilter(
    name,
    {
      name: nameOf(name),
      logGroupName: appLogGroup,
      pattern,
      metricTransformation: {
        name,
        namespace: "ClothingStore",
        value: "1",
        defaultValue: "0",
      },
    },
    { dependsOn: [service] }
  )
  new aws.cloudwatch.MetricAlarm(name, {
    name: nameOf(name),
    namespace: "ClothingStore",
    metricName: filter.metricTransformation.name,
    statistic: "Sum",
    period: 300,
    evaluationPeriods: 1,
    threshold: 1,
    comparisonOperator: "GreaterThanOrEqualToThreshold",
    // no log lines at all is the healthy case
    treatMissingData: "notBreaching",
    alarmActions: [alerts.arn],
    tags,
  })
}

// a payment whose amount, currency or order did not match: money to look at
alertOnLog(
  "payment-mismatch",
  '{ $.message = "stripe payment did not match its order" }'
)
// the webhook answered with an error, so Stripe is retrying the delivery
alertOnLog(
  "webhook-failed",
  '{ $.message = "stripe webhook failed" }'
)
// a message was tried the most times allowed and is still unsent
alertOnLog(
  "email-gave-up",
  '{ $.message = "email gave up after repeated failures" }'
)
// a cancelled order is paid and Stripe refused the refund
alertOnLog(
  "refund-failed",
  '{ $.message = "*refund failed" }'
)
// a step of the scheduled upkeep threw
alertOnLog(
  "maintenance-failed",
  '{ $.message = "maintenance step failed*" }'
)

// A task of the cluster that stopped with an error, whatever the reason: the
// upkeep crashing, the app crashing, a migration failing.
const stopped = new aws.cloudwatch.EventRule(
  "task-failed",
  {
    name: nameOf("task-failed"),
    eventPattern: cluster.arn.apply((arn) =>
      JSON.stringify({
        source: ["aws.ecs"],
        "detail-type": ["ECS Task State Change"],
        detail: {
          clusterArn: [arn],
          lastStatus: ["STOPPED"],
          containers: { exitCode: [{ "anything-but": 0 }] },
        },
      })
    ),
    tags,
  }
)

new aws.cloudwatch.EventTarget("task-failed", {
  rule: stopped.name,
  arn: alerts.arn,
})

// lets EventBridge publish to the topic
new aws.sns.TopicPolicy("alerts", {
  arn: alerts.arn,
  policy: alerts.arn.apply((arn) =>
    JSON.stringify({
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Principal: { Service: "events.amazonaws.com" },
          Action: "sns:Publish",
          Resource: arn,
        },
      ],
    })
  ),
})

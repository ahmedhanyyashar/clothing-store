import * as aws from "@pulumi/aws"

import { server } from "../compute/server"
import { alertEmail, nameOf, tags } from "../config"
import { createFailureAlarms } from "./failure-alarms"
import { appLogGroup, metricNamespace } from "./log-group"

// One topic for everything that needs a person. Each alert below is an email
// to alertEmail, and each has a runbook in docs/runbooks.md. The app's
// container log goes to one CloudWatch log group (operations/log-group.ts).
export const alerts = new aws.sns.Topic("alerts", {
  name: nameOf("alerts"),
  tags,
})

new aws.sns.TopicSubscription("alerts-email", {
  topic: alerts.arn,
  protocol: "email",
  endpoint: alertEmail,
})

// The server's own checks failed: the machine or its network is broken.
new aws.cloudwatch.MetricAlarm("server-status", {
  name: nameOf("server-status"),
  namespace: "AWS/EC2",
  metricName: "StatusCheckFailed",
  dimensions: { InstanceId: server.id },
  statistic: "Maximum",
  period: 300,
  evaluationPeriods: 2,
  threshold: 1,
  comparisonOperator: "GreaterThanOrEqualToThreshold",
  treatMissingData: "breaching",
  alarmActions: [alerts.arn],
  tags,
})

// The upkeep timer reports one point each time it finishes (compute/server.ts).
// A timer that is missing, stopped or failing sends none, so no points in two
// hours is the alarm.
new aws.cloudwatch.MetricAlarm("upkeep-timer", {
  name: nameOf("upkeep-timer"),
  namespace: metricNamespace,
  metricName: "UpkeepSucceeded",
  statistic: "Sum",
  period: 3600,
  evaluationPeriods: 2,
  threshold: 1,
  comparisonOperator: "LessThanThreshold",
  treatMissingData: "breaching",
  alarmActions: [alerts.arn],
  tags,
})

// Payment, webhook, refund and email failures, found in the app's log.
createFailureAlarms(alerts.arn)

// More than 20 failed email sign-ins in ten minutes: someone is guessing
// passwords. The app logs one "sign-in failed" line per refusal
// (src/features/auth/sign-in-log.ts).
const signInFailures = new aws.cloudwatch.LogMetricFilter(
  "sign-in-failed",
  {
    name: nameOf("sign-in-failed"),
    logGroupName: appLogGroup.name,
    pattern: '{ $.message = "sign-in failed" }',
    metricTransformation: {
      name: "sign-in-failed",
      namespace: metricNamespace,
      value: "1",
      defaultValue: "0",
    },
  }
)

new aws.cloudwatch.MetricAlarm("sign-in-failed", {
  name: nameOf("sign-in-failed"),
  namespace: metricNamespace,
  metricName: signInFailures.metricTransformation.name,
  statistic: "Sum",
  period: 600,
  evaluationPeriods: 1,
  threshold: 20,
  comparisonOperator: "GreaterThanThreshold",
  treatMissingData: "notBreaching",
  alarmActions: [alerts.arn],
  tags,
})

// A t4g.micro earns CPU credits and spends them under load. With none left it
// is held to a fraction of its speed and the site slows to a crawl.
new aws.cloudwatch.MetricAlarm("cpu-credits", {
  name: nameOf("cpu-credits"),
  namespace: "AWS/EC2",
  metricName: "CPUCreditBalance",
  dimensions: { InstanceId: server.id },
  statistic: "Minimum",
  period: 300,
  evaluationPeriods: 3,
  threshold: 20,
  comparisonOperator: "LessThanThreshold",
  treatMissingData: "notBreaching",
  alarmActions: [alerts.arn],
  tags,
})

import * as aws from "@pulumi/aws"

import { server } from "../compute/server"
import { alertEmail, nameOf, tags } from "../config"

// One topic for everything that needs a person. Each alert below is an email
// to alertEmail, and each has a runbook in docs/runbooks.md. The app's own
// errors are in its container log on the server (docs/runbooks.md says how to
// read it); there is no log service to pay for.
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

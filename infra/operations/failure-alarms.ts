import * as aws from "@pulumi/aws"
import * as pulumi from "@pulumi/pulumi"

import { nameOf, tags } from "../config"
import { appLogGroup, metricNamespace } from "./log-group"

/**
 * The failures a person must hear about by email, each found by the `message`
 * the app logs for it (src/app/api/webhooks/stripe/route.ts,
 * src/features/admin/order-actions.ts, src/lib/email/mailer.ts).
 */
export const failureAlarmDefinitions = [
  {
    name: "payment-mismatch",
    message: "stripe payment did not match its order",
  },
  {
    name: "webhook-failed",
    message: "stripe webhook failed",
  },
  { name: "refund-failed", message: "*refund failed" },
  {
    name: "email-gave-up",
    message: "email gave up after repeated failures",
  },
] as const

export function createFailureAlarms(
  topicArn: pulumi.Input<string>
) {
  return failureAlarmDefinitions.map(
    ({ name, message }) => {
      const filter = new aws.cloudwatch.LogMetricFilter(
        name,
        {
          name: nameOf(name),
          logGroupName: appLogGroup.name,
          pattern: `{ $.message = "${message}" }`,
          metricTransformation: {
            name,
            namespace: metricNamespace,
            value: "1",
            defaultValue: "0",
          },
        }
      )
      return new aws.cloudwatch.MetricAlarm(name, {
        name: nameOf(name),
        namespace: metricNamespace,
        metricName: filter.metricTransformation.name,
        statistic: "Sum",
        period: 300,
        evaluationPeriods: 1,
        threshold: 1,
        comparisonOperator: "GreaterThanOrEqualToThreshold",
        treatMissingData: "notBreaching",
        alarmActions: [topicArn],
        tags,
      })
    }
  )
}

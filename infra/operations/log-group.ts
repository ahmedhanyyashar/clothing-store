import * as aws from "@pulumi/aws"

import { environment, nameOf, tags } from "../config"

// The app's container log, shipped by Docker's awslogs driver (server/shop.sh).
// Kept two weeks: long enough to look into an alarm, short enough to cost
// almost nothing.
export const appLogGroup = new aws.cloudwatch.LogGroup(
  "app",
  {
    name: `/${nameOf("app")}`,
    retentionInDays: 14,
    tags,
  }
)

/** Where the server puts its own metrics (the upkeep heartbeat). */
export const metricNamespace = `ClothingStore/${environment}`

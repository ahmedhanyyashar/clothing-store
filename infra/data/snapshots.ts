import * as aws from "@pulumi/aws"

import { nameOf, tags } from "../config"
import { snapshotTag } from "./snapshot-tag"

// The database lives on the server's disk, so a snapshot of that disk is the
// backup (docs/runbooks.md, "Back up and restore"). Amazon Data Lifecycle
// Manager takes one every day and deletes the ones past the last seven. A
// snapshot of an encrypted disk is encrypted.
const role = new aws.iam.Role("snapshots", {
  name: nameOf("snapshots"),
  assumeRolePolicy: aws.iam
    .getPolicyDocument({
      statements: [
        {
          actions: ["sts:AssumeRole"],
          principals: [
            {
              type: "Service",
              identifiers: ["dlm.amazonaws.com"],
            },
          ],
        },
      ],
    })
    .then((doc) => doc.json),
})

new aws.iam.RolePolicyAttachment("snapshots", {
  role: role.name,
  policyArn:
    "arn:aws:iam::aws:policy/service-role/AWSDataLifecycleManagerServiceRole",
})

export const dailySnapshots = new aws.dlm.LifecyclePolicy(
  "daily-snapshots",
  {
    description: "Daily snapshot of the shop server's disk",
    executionRoleArn: role.arn,
    state: "ENABLED",
    policyDetails: {
      resourceTypes: ["VOLUME"],
      targetTags: { [snapshotTag.key]: snapshotTag.value },
      schedules: [
        {
          name: "daily",
          createRule: {
            interval: 24,
            intervalUnit: "HOURS",
            times: "03:00",
          },
          retainRule: { count: 7 },
          copyTags: true,
          tagsToAdd: { ...tags, SnapshotOf: "daily" },
        },
      ],
    },
    tags,
  }
)

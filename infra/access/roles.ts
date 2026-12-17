import * as aws from "@pulumi/aws"
import * as pulumi from "@pulumi/pulumi"

import { nameOf } from "../config"
import { photosBucket } from "../data/storage"
import {
  appLogGroup,
  metricNamespace,
} from "../operations/log-group"

// What the server may do: be managed through Systems Manager (that is how it
// is deployed to, with no SSH), pull the app's images, and use its own photo
// bucket. No keys are stored anywhere; the AWS library picks these
// credentials up on its own.
export const serverRole = new aws.iam.Role("server", {
  name: nameOf("server"),
  assumeRolePolicy: aws.iam
    .getPolicyDocument({
      statements: [
        {
          actions: ["sts:AssumeRole"],
          principals: [
            {
              type: "Service",
              identifiers: ["ec2.amazonaws.com"],
            },
          ],
        },
      ],
    })
    .then((doc) => doc.json),
})

new aws.iam.RolePolicyAttachment("server-ssm", {
  role: serverRole.name,
  policyArn:
    "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore",
})

new aws.iam.RolePolicyAttachment("server-ecr", {
  role: serverRole.name,
  policyArn:
    "arn:aws:iam::aws:policy/AmazonEC2ContainerRegistryReadOnly",
})

new aws.iam.RolePolicy("server-photos", {
  role: serverRole.name,
  policy: pulumi.jsonStringify({
    Version: "2012-10-17",
    Statement: [
      {
        // sign uploads (put), check them (get), delete a photo's file
        Effect: "Allow",
        Action: [
          "s3:PutObject",
          "s3:GetObject",
          "s3:DeleteObject",
        ],
        Resource: pulumi.interpolate`${photosBucket.arn}/*`,
      },
      {
        // list, for the command that removes unused files
        Effect: "Allow",
        Action: ["s3:ListBucket"],
        Resource: photosBucket.arn,
      },
    ],
  }),
})

// The container log goes to CloudWatch, and the upkeep timer reports that it
// ran. Nothing else.
new aws.iam.RolePolicy("server-observability", {
  role: serverRole.name,
  policy: pulumi.jsonStringify({
    Version: "2012-10-17",
    Statement: [
      {
        Effect: "Allow",
        Action: [
          "logs:CreateLogStream",
          "logs:PutLogEvents",
        ],
        Resource: pulumi.interpolate`${appLogGroup.arn}:*`,
      },
      {
        Effect: "Allow",
        Action: ["cloudwatch:PutMetricData"],
        Resource: "*",
        Condition: {
          StringEquals: {
            "cloudwatch:namespace": metricNamespace,
          },
        },
      },
    ],
  }),
})

export const serverProfile = new aws.iam.InstanceProfile(
  "server",
  { name: nameOf("server"), role: serverRole.name }
)

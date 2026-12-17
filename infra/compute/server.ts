import * as fs from "fs"
import * as path from "path"

import * as aws from "@pulumi/aws"
import * as pulumi from "@pulumi/pulumi"

import { serverProfile } from "../access/roles"
import {
  emailFrom,
  emulator,
  googleClientId,
  nameOf,
  protectData,
  restoreSampleData,
  tags,
} from "../config"
import {
  betterAuthSecret,
  databaseName,
  databasePassword,
  databaseUrl,
  googleClientSecret,
  smtpUrl,
  stripeSecretKey,
  stripeWebhookSecret,
} from "../data/secrets"
import { snapshotTag } from "../data/snapshot-tag"
import { photosBucket } from "../data/storage"
import { photosUrl } from "../edge/photos"
import { appUrl } from "../edge/site"
import { serverSecurityGroup } from "../network/security-groups"
import { publicSubnetId } from "../network/vpc"
import {
  appLogGroup,
  metricNamespace,
} from "../operations/log-group"
import { address } from "./address"
import { ecrRepo } from "./registry"

/**
 * The one server: the app and Postgres, as two containers started by
 * server/shop.sh. An ARM instance with 1 GB of memory; infra/README.md shows
 * the measurement that it is enough, and the swap file below is only a
 * safety margin for a moment of pressure.
 */
// An emulator has no public image parameters, so there a fixed id stands in.
const image = emulator
  ? pulumi.output({ value: "ami-00000000" })
  : aws.ssm.getParameterOutput({
      name: "/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-arm64",
    })

const shopScript = fs
  .readFileSync(
    path.join(__dirname, "..", "server", "shop.sh")
  )
  .toString("base64")

// A line for a value that may be unset: left out entirely when it is.
function optionalLine(
  name: string,
  value: pulumi.Input<string> | undefined
) {
  return pulumi
    .output(value)
    .apply((v) => (v ? `${name}=${v}\n` : ""))
}

// The files the script reads. Only root can read them.
const appEnvironment = pulumi.interpolate`NODE_ENV=production
DATABASE_URL=${databaseUrl}
NEXT_PUBLIC_APP_URL=${appUrl}
EMAIL_FROM=${emailFrom}
${optionalLine("GOOGLE_CLIENT_ID", googleClientId)}S3_REGION=${aws.config.region}
S3_BUCKET=${photosBucket.bucket}
S3_PUBLIC_URL=${photosUrl}
BETTER_AUTH_SECRET=${betterAuthSecret}
${optionalLine("GOOGLE_CLIENT_SECRET", googleClientSecret)}STRIPE_SECRET_KEY=${stripeSecretKey}
STRIPE_WEBHOOK_SECRET=${stripeWebhookSecret}
${optionalLine("SMTP_URL", smtpUrl)}`

const databaseEnvironment = pulumi.interpolate`POSTGRES_USER=postgres
POSTGRES_PASSWORD=${databasePassword.result}
POSTGRES_DB=${databaseName}
`

const imagesFile = pulumi.interpolate`REGISTRY=${ecrRepo.url.apply((url) => url.split("/")[0])}
APP_IMAGE=${ecrRepo.url}:latest
MIGRATE_IMAGE=${ecrRepo.url}:migrate-latest
LOG_GROUP=${appLogGroup.name}
LOG_REGION=${aws.config.region}
`

function timer(
  name: string,
  command: string,
  schedule: string,
  // A finished run puts one point on the UpkeepSucceeded metric; a failed run
  // puts none, and the alarm in operations/alerts.ts counts the missing points.
  heartbeat = false
) {
  const report = heartbeat
    ? `ExecStartPost=/usr/bin/aws cloudwatch put-metric-data --region ${aws.config.region} --namespace ${metricNamespace} --metric-name UpkeepSucceeded --value 1\n`
    : ""
  return `cat > /etc/systemd/system/shop-${name}.service <<'EOF'
[Unit]
Description=Shop ${name}
After=docker.service
[Service]
Type=oneshot
ExecStart=/opt/shop/shop.sh task ${command}
${report}EOF
cat > /etc/systemd/system/shop-${name}.timer <<'EOF'
[Timer]
OnCalendar=${schedule}
Persistent=true
[Install]
WantedBy=timers.target
EOF
systemctl enable --now shop-${name}.timer
`
}

const userData = pulumi.interpolate`#!/bin/bash
set -euo pipefail

# a swap file: a margin for a moment of memory pressure, not for daily use
fallocate -l 1G /swapfile
chmod 600 /swapfile
mkswap /swapfile
swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab

dnf install -y docker
systemctl enable --now docker

install -d -m 700 /opt/shop
echo '${shopScript}' | base64 -d > /opt/shop/shop.sh
chmod 700 /opt/shop/shop.sh
cat > /opt/shop/app.env <<'EOF'
${appEnvironment}
EOF
cat > /opt/shop/database.env <<'EOF'
${databaseEnvironment}
EOF
cat > /opt/shop/images <<'EOF'
${imagesFile}
EOF
chmod 600 /opt/shop/app.env /opt/shop/database.env /opt/shop/images

# settles card orders whose payment events never arrived, retries unsent email,
# sweeps unused photos and deletes stale rows
${timer("maintenance", "node maintenance.mjs", "*:0/30", true)}
${
  restoreSampleData
    ? // puts the sample shop back; it replaces every product, so only for a demonstration
      timer(
        "restore-sample-data",
        "node seed.mjs",
        "*-*-* 03:00:00"
      )
    : ""
}
# the database and the app start with the first deploy, once the images exist
`

export const server = new aws.ec2.Instance(
  "server",
  {
    ami: image.value,
    instanceType: "t4g.micro",
    subnetId: publicSubnetId,
    vpcSecurityGroupIds: [serverSecurityGroup.id],
    iamInstanceProfile: serverProfile.name,
    rootBlockDevice: {
      volumeType: "gp3",
      volumeSize: 20,
      encrypted: true,
    },
    // IMDSv2 only. Two hops, so the app container (which needs the role for
    // the photo bucket) can reach it through Docker's network.
    metadataOptions: {
      httpTokens: "required",
      httpPutResponseHopLimit: 2,
    },
    // the tag the daily snapshot policy looks for (data/snapshots.ts)
    volumeTags: {
      ...tags,
      [snapshotTag.key]: snapshotTag.value,
    },
    disableApiTermination: protectData,
    userData,
    tags: { ...tags, Name: nameOf("server") },
  },
  // The database lives on this disk: a newer image or a changed start-up
  // script must not replace the machine. Both apply only when it is created.
  { ignoreChanges: ["ami", "userData"] }
)

new aws.ec2.EipAssociation("server", {
  instanceId: server.id,
  allocationId: address.id,
})

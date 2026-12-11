import * as aws from "@pulumi/aws"

import { emulator, tags } from "../config"
import { vpc } from "./vpc"

// CloudFront's own addresses. The server accepts web traffic from them and
// from nowhere else, so the site cannot be reached around CloudFront.
// (An emulator has no such list, so there the server is open.)
const cloudfrontAddresses = emulator
  ? undefined
  : aws.ec2.getManagedPrefixListOutput({
      name: "com.amazonaws.global.cloudfront.origin-facing",
    })

// No SSH port: the server is reached through Systems Manager, which needs
// only the outgoing rule.
export const serverSecurityGroup =
  new aws.ec2.SecurityGroup("server", {
    vpcId: vpc.vpcId,
    description:
      "The shop server: HTTP from CloudFront only",
    ingress: [
      {
        protocol: "tcp",
        fromPort: 80,
        toPort: 80,
        ...(cloudfrontAddresses
          ? { prefixListIds: [cloudfrontAddresses.id] }
          : { cidrBlocks: ["0.0.0.0/0"] }),
      },
    ],
    // A group made by Pulumi has no outgoing rule unless it is given one.
    egress: [
      {
        protocol: "-1",
        fromPort: 0,
        toPort: 0,
        cidrBlocks: ["0.0.0.0/0"],
      },
    ],
    tags: { ...tags, Name: "clothing-store-server" },
  })

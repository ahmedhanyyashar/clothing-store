import * as aws from "@pulumi/aws"

import { tags } from "../config"

// A fixed address, so the CloudFront origin survives a stop and start. It is
// made apart from the server because the site needs its name and the server
// needs the site's address.
export const address = new aws.ec2.Eip("server", {
  domain: "vpc",
  tags,
})

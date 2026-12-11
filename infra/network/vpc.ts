import * as aws from "@pulumi/aws"

import { tags } from "../config"

/**
 * The network: one public subnet and an internet gateway. There is no NAT
 * gateway and no private tier, because the one server is the only thing in
 * it; its security group (security-groups.ts) is what keeps it closed.
 */
const network = new aws.ec2.Vpc("main", {
  cidrBlock: "10.0.0.0/16",
  enableDnsHostnames: true,
  enableDnsSupport: true,
  tags: { ...tags, Name: "clothing-store" },
})

const gateway = new aws.ec2.InternetGateway("main", {
  vpcId: network.id,
  tags,
})

const subnet = new aws.ec2.Subnet("public", {
  vpcId: network.id,
  cidrBlock: "10.0.0.0/24",
  availabilityZone: aws.getAvailabilityZonesOutput({
    state: "available",
  }).names[0],
  mapPublicIpOnLaunch: true,
  tags: { ...tags, Name: "clothing-store-public" },
})

const routes = new aws.ec2.RouteTable("public", {
  vpcId: network.id,
  routes: [
    { cidrBlock: "0.0.0.0/0", gatewayId: gateway.id },
  ],
  tags,
})

new aws.ec2.RouteTableAssociation("public", {
  subnetId: subnet.id,
  routeTableId: routes.id,
})

export const vpc = { vpcId: network.id }
export const publicSubnetId = subnet.id

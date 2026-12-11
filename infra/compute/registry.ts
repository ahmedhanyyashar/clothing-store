import * as awsx from "@pulumi/awsx"

import { protectData } from "../config"

export const ecrRepo = new awsx.ecr.Repository("app", {
  forceDelete: !protectData,
})

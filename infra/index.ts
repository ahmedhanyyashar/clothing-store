import { deploy } from "./access/github-deploy"

import "./budget"
import "./data/snapshots"
import "./operations/alerts"

import { ecrRepo } from "./compute/registry"
import { server } from "./compute/server"
import { photosBucket } from "./data/storage"
import { photosUrl } from "./edge/photos"
import { appUrl, nameServers } from "./edge/site"

// What the deploy workflow needs, as GitHub environment variables (README.md
// shows how to copy them over).
// how GitHub signs in: AWS_ROLE_ARN is a variable, the key is two secrets
export const AWS_ROLE_ARN =
  "roleArn" in deploy ? deploy.roleArn : ""
export const AWS_ACCESS_KEY_ID =
  "accessKeyId" in deploy ? deploy.accessKeyId : undefined
export const AWS_SECRET_ACCESS_KEY =
  "secretAccessKey" in deploy
    ? deploy.secretAccessKey
    : undefined
export const ECR_REPOSITORY_URL = ecrRepo.url
export const INSTANCE_ID = server.id
export const APP_URL = appUrl
export const S3_BUCKET = photosBucket.bucket
export const S3_PUBLIC_URL = photosUrl

// with a domain of your own: give these name servers to its registrar
export const NAME_SERVERS = nameServers ?? []

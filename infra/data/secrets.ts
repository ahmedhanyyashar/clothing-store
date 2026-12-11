import * as pulumi from "@pulumi/pulumi"
import * as random from "@pulumi/random"

const config = new pulumi.Config()

// The generated password has characters that mean something in a URL; left as
// they are, they silently corrupt the connection string.
export const databasePassword = new random.RandomPassword(
  "database",
  { length: 32, special: false }
)

export const databaseName = "clothing_store"

// "shop-database" is the container shop.sh starts the database in
export const databaseUrl = pulumi.interpolate`postgresql://postgres:${databasePassword.result.apply(encodeURIComponent)}@shop-database:5432/${databaseName}`

// The secrets stay in the stack's encrypted config and go to the server in its
// start-up script (compute/server.ts), which keeps them in files only root can
// read. There is no secrets service to pay for.
export const betterAuthSecret = config.requireSecret(
  "betterAuthSecret"
)
// optional: Google sign-in exists only when this and googleClientId are set
export const googleClientSecret = config.getSecret(
  "googleClientSecret"
)
export const stripeSecretKey = config.requireSecret(
  "stripeSecretKey"
)
export const stripeWebhookSecret = config.requireSecret(
  "stripeWebhookSecret"
)
// optional; without it the app sends no mail. An SMTP URL such as
// smtps://user:password@email-smtp.eu-north-1.amazonaws.com
export const smtpUrl = config.getSecret("smtpUrl")

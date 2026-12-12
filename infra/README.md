# Infrastructure

The shop's AWS infrastructure as a Pulumi (TypeScript) program, for the one
AWS environment, **production**. (Working on the shop at home, with `pnpm dev`
and `pnpm compose`, is the other environment and involves no AWS at all.) You
run `pulumi up` yourself, once; the app is then delivered by the Deploy
workflow.

## The topology

```
                      internet
                          |
                 CloudFront (HTTPS) ----------- CloudFront (photos)
                          |                           |
   VPC 10.0.0.0/16        |                           |
  +-----------------------|---------------------+     |
  | public subnet   one EC2 server (t4g.micro)  |     |
  |                   app container ------------+-----+-- S3 bucket (private)
  |                   Postgres container        |
  +---------------------------------------------+
```

The server takes web traffic from CloudFront's addresses and nowhere else. The
database is a container on the same private Docker network and publishes no
port. There is no way in for administration either: commands run through AWS
Systems Manager. The server has an Elastic IP so that CloudFront's address for
it does not change when the machine is restarted.

| Folder        | What it holds                                                                                                                                                                                                                                        |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `network/`    | The VPC with one public subnet, and the server's security group.                                                                                                                                                                                     |
| `data/`       | The private photo bucket, and the secrets (kept in the stack's encrypted configuration and written to the server).                                                                                                                                   |
| `access/`     | The role the server runs as, and the role or user GitHub Actions deploys with.                                                                                                                                                                       |
| `compute/`    | The image registry, the server, and its Elastic IP.                                                                                                                                                                                                  |
| `edge/`       | CloudFront for the site (and a domain, if you have one) and for the photos.                                                                                                                                                                          |
| `operations/` | The alarms: `server-status` (the machine's checks failed) and `cpu-credits` (the CPU credits are nearly spent). The upkeep (every 30 minutes, and the nightly demo-data reload when `restoreSampleData` is on) runs as systemd timers on the server. |
| `server/`     | `shop.sh`, the script the server runs to deploy and start the containers, and `measure-memory.sh`, which measures them.                                                                                                                              |
| `budget.ts`   | A monthly spending alert by email.                                                                                                                                                                                                                   |

The server gets its S3 access from a role, so no AWS key is stored in the app. GitHub
signs in to deploy in one of two ways (the `githubAuth` setting): a short-lived
token that AWS trusts for this repository and environment only (`oidc`, no
secret anywhere), or a dedicated user that can only push images and update this
server, whose access key is a GitHub secret (`key`). This account's
organisation forbids the first, so it uses the second; its trade-off is in
`access/github-deploy.ts`.

**Region.** The organisation that owns this account allows only `eu-north-1`
(Stockholm), so that is where everything is built. It also means no domain of
your own: a CloudFront certificate for one must be in `us-east-1`.

## What it costs

With the stack running and no traffic, about **$12 a month** in `eu-north-1`:
the server $6.28, its 20 GB disk $1.67, the public IPv4 address $3.65, and under
$1 for the registry, the photo bucket and the two alarms. CloudFront stays in
its free tier at demonstration traffic. [../docs/costs.md](../docs/costs.md) is
the itemised estimate, made by the `tools cost` estimator from `pulumi preview
--json`, server and disk included. The budget alert emails you at 80% of
`budgetUsd` (20 by default).

It is meant to be applied for a demonstration and then removed with
`pulumi destroy`.

## Does it fit in 1 GB?

`server/measure-memory.sh` starts the two containers with the same script and
limits the server uses, runs the app's pages and the upkeep against them, and
adds the memory of the host. Measured: the app peaks at 184 MiB, the database
at 53 MiB, the upkeep run at 113 MiB, and the host is taken as 250 MiB, which
is 599 of the 900 MiB a `t4g.micro` leaves. The containers run as amd64 images
in that measurement and the host figure is an assumption, not a measurement; a
1 GB swap file on the server is a margin for a moment of pressure. The
deploy workflow builds the images on an arm64 runner, so the server runs arm64
images.

**Choices that matter.**

- The server's image and start-up script are applied only when it is created
  (`ignoreChanges`): the database lives on the root disk, so a changed script
  or newer image must not replace the machine. A changed secret therefore
  reaches the server by hand, as [../docs/runbooks.md](../docs/runbooks.md)
  shows (Rotate a secret).
- There are no managed backups; the runbook shows how to take a snapshot or a
  dump.
- A deploy restarts the app, so the site is down for a few seconds.

## Where the state lives

Pulumi remembers what it has built in a _state_ file; without it the next `up`
would not know what exists. Here it lives in an **S3 bucket in your own AWS
account**, so there is no other account to depend on. The bucket has to exist
before the first apply, so it is created once by hand (it is not part of the
stack, which would make the stack depend on itself):

```bash
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
BUCKET=clothing-store-pulumi-state-$ACCOUNT
aws s3api create-bucket --bucket $BUCKET --region eu-north-1 \n  --create-bucket-configuration LocationConstraint=eu-north-1
aws s3api put-bucket-versioning --bucket $BUCKET --versioning-configuration Status=Enabled
aws s3api put-public-access-block --bucket $BUCKET --public-access-block-configuration   BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
pulumi login s3://$BUCKET
```

Versioning keeps every earlier state, so a bad update can be undone. The
secrets in the stack are encrypted with a passphrase you choose; keep it in a
password manager and export it whenever you run Pulumi
(`export PULUMI_CONFIG_PASSPHRASE=...`). Without it the secrets cannot be read.
The state is never committed. Only you run Pulumi; CI does not.

## Setting it up

You need an AWS account, the AWS CLI signed in to it (`aws sts get-caller-identity`
should work), and the Pulumi CLI.

```bash
cd infra
npm install
pulumi login s3://$BUCKET         # see "Where the state lives"
pulumi stack select --create production
```

Fill in the non-secret settings in `Pulumi.production.yaml` (the `CHANGE-ME`
values), then the secrets. A secret is written into that file only in encrypted
form, and only the stack's key can read it:

```bash
pulumi config set --secret betterAuthSecret "$(openssl rand -base64 32)"
pulumi config set --secret stripeSecretKey <sk_test_... from Stripe>
pulumi config set --secret stripeWebhookSecret <whsec_... see below>
```

The shop needs only these and Stripe. Two more settings are optional:

```bash
pulumi config set googleClientId <from the Google console>
pulumi config set --secret googleClientSecret <from the Google console>
pulumi config set --secret smtpUrl "smtps://USER:PASSWORD@email-smtp.eu-north-1.amazonaws.com"
```

- Without `googleClientId` and `googleClientSecret` (both are needed), there is
  no "Continue with Google" button and sign-in is by email and password.
- Without `smtpUrl`, the shop sends no mail. Messages are kept in the outbox as
  unsent, and an email sign-up needs no confirmed address. Set it later and the
  next deploy turns confirmation on.

The email address in `emailFrom` must be verified in Amazon SES, and the SMTP
user and password are SES SMTP credentials. Check what your AWS plan allows
(a new SES account starts in a sandbox that only sends to verified addresses).

```bash
pulumi preview                    # read what it will create
pulumi up
```

The first apply takes about 10 minutes, mostly CloudFront. The server then
starts, installs Docker and waits for the first deploy to bring the images.

## After the first apply

1. **Copy the outputs into a GitHub environment.** In the repository settings,
   create an environment named `production` and add these as
   _variables_ (none is secret). `pulumi stack output NAME` prints each:
   `ECR_REPOSITORY_URL`, `INSTANCE_ID`, `APP_URL`,
   `S3_BUCKET`, `S3_PUBLIC_URL`, and also `AWS_REGION` (`eu-north-1`). With
   `githubAuth: key`, add the deploy user's key as two _secrets_ of the same
   environment (`pulumi stack output AWS_ACCESS_KEY_ID --show-secrets`, and the
   same for `AWS_SECRET_ACCESS_KEY`); with `oidc`, add `AWS_ROLE_ARN` as a
   variable instead. Add
   `NEXT_PUBLIC_GA_ID` too if you use analytics.
2. **Tell Google and Stripe the address.** `APP_URL` is where the site lives
   (a `dxxxx.cloudfront.net` address unless you set `domainName`). Add
   `APP_URL/api/auth/callback/google` as a redirect URI in the Google console, and
   run `pnpm stripe:webhook <APP_URL>` with the Stripe CLI signed in to the
   right account. It leaves an existing endpoint for `APP_URL/api/webhooks/stripe`
   alone; when there is none it creates one and stores its `whsec_` secret in
   `stripeWebhookSecret` without printing it. Then run `pulumi up` again. After
   any deploy, or by hand, `pnpm smoke <APP_URL>` checks the pages, the demo
   data and the webhook route from the outside.
3. **Turn deploying on.** In the `production` environment's settings, allow
   deployments from the `main` branch only. Then set the repository variable
   `DEPLOY_ENABLED` to `true` (Settings, Secrets and variables, Actions,
   Variables) and run the _Deploy_ workflow once from the Actions tab.
4. **From then on it is continuous delivery.** Whenever CI passes on `main`, the
   _Deploy_ workflow deploys that exact commit: it builds the app image and the
   migration image, pushes them, and tells the server (through Systems Manager)
   to run `shop.sh deploy`: the server pulls both, runs the migration (and
   stops if it fails, leaving the running version alone), restarts the app on
   the new image, and the workflow checks `APP_URL/api/ready`. The workflow
   waits for the server's command with `aws ssm wait command-executed`, which
   polls for about three minutes; a deploy that takes longer is reported as
   failed while it may still be running, so look at the command's output
   before rerunning it. A migration therefore has to work
   with the version still running: add a column in one release, use it in the
   next, drop the old one after that.
5. **Before you destroy the stack, set `DEPLOY_ENABLED` to anything but
   `true`**, or every merge will try to deploy to something that is gone.
6. **The shop fills itself** with the demo data on the first deploy: every deploy
   runs the bundled `seed.mjs --if-empty` on the server, which loads the demo
   data only when the shop has no products, and makes the demo accounts the
   sign-in page's buttons use. To reset the shop to the demo data, run the
   _Seed the demo data_ workflow from the Actions tab: it **replaces all
   products**.

## Trying it without AWS

The whole program can be previewed with Floci, a local AWS emulator, with
no account and no cost. This is how the program was checked before it was ever
pointed at AWS: it proves the resources and their wiring are valid, not that AWS
will accept every setting.

```bash
docker run -d --rm --name floci -p 4566:4566 floci/floci:2.0.1
export PULUMI_CONFIG_PASSPHRASE=local AWS_ENDPOINT_URL=http://localhost:4566   AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test AWS_REGION=us-east-1
pulumi login file://.pulumi-state && pulumi stack init local
pulumi config set aws:region eu-north-1
pulumi config set aws:skipCredentialsValidation true
pulumi config set aws:skipMetadataApiCheck true
pulumi config set aws:skipRequestingAccountId true
pulumi config set emulator true      # the emulator has no CloudFront address list or image parameter
pulumi config set environment local
pulumi config set githubRepo owner/name
pulumi config set emailFrom no-reply@example.com
pulumi config set alertEmail me@example.com
for s in betterAuthSecret stripeSecretKey stripeWebhookSecret; do
  pulumi config set --secret $s placeholder; done
pulumi preview
```

(Run `pulumi up` there only to see the emulator accept the calls; it says nothing
about AWS itself.)

## Taking it down

```bash
pulumi destroy
```

removes everything the stack created, including the database and the
photos. A production stack keeps its database (deletion protection) until you
turn that off.

## Checking changes

`npm run typecheck` checks the program, and CI runs it. Only `pulumi preview`
against a real account shows what would change.

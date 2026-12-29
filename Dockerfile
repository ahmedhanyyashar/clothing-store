# syntax=docker/dockerfile:1

# Two images come out of this file, built from the same commit:
#
#   (default)         the app: a Next.js standalone server and nothing else
#   --target migrate   a one-off job image that runs `prisma migrate deploy`
#
# The Prisma CLI is large and only needed for the seconds a migration takes, so
# it lives in its own image instead of the running app. The deploy builds and
# pushes both with the same tag, so a migration and the code that needs it
# always ship together.

# The base image is pinned to the runtime major and its digest, so a build
# today and a build next month start from the same bytes. To move it: pull the
# new digest with `docker buildx imagetools inspect node:24-alpine`, change
# the digest on all three FROM lines, build both targets, and commit the change
# on its own. `pnpm check:images` fails a FROM line that carries no digest.
# Digest of node:24-alpine (the multi-platform index), read 2026-12-10.

# ---- dependencies ----------------------------------------------------------
FROM node:24-alpine@sha256:0b019592717d952c939500c73f855a8441f7b6d0b9ad4b4cdcaf086c7de477c4 AS deps
RUN npm install -g pnpm@12.18.0
WORKDIR /app
ENV HUSKY=0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

# ---- build -----------------------------------------------------------------
FROM deps AS build
WORKDIR /app

# Real, non-secret values for the target environment: NEXT_PUBLIC_* is inlined
# into the browser bundle, and next.config.ts allows the photo host from the
# S3_* values.
ARG NEXT_PUBLIC_APP_URL=http://localhost:3000
ARG NEXT_PUBLIC_GA_ID=
ARG NEXT_PUBLIC_POSTHOG_KEY=
ARG NEXT_PUBLIC_POSTHOG_HOST=
ARG NEXT_PUBLIC_POSTHOG_REPLAY=
ARG S3_BUCKET=build-placeholder-bucket
ARG S3_REGION=us-east-1
ARG S3_PUBLIC_URL=
ENV NEXT_PUBLIC_APP_URL=${NEXT_PUBLIC_APP_URL} \
    NEXT_PUBLIC_GA_ID=${NEXT_PUBLIC_GA_ID} \
    NEXT_PUBLIC_POSTHOG_KEY=${NEXT_PUBLIC_POSTHOG_KEY} \
    NEXT_PUBLIC_POSTHOG_HOST=${NEXT_PUBLIC_POSTHOG_HOST} \
    NEXT_PUBLIC_POSTHOG_REPLAY=${NEXT_PUBLIC_POSTHOG_REPLAY} \
    S3_BUCKET=${S3_BUCKET} \
    S3_REGION=${S3_REGION} \
    S3_PUBLIC_URL=${S3_PUBLIC_URL}

# Placeholders only. `next build` loads route modules that read the validated
# environment, which needs *a* value to start. None of these reach the runtime
# stages (they are separate FROMs); the real ones arrive from the task
# definition when the container runs.
ENV DATABASE_URL=postgresql://build:build@localhost:5432/build \
    SMTP_URL=smtp://localhost:1025 \
    EMAIL_FROM=build@example.com \
    BETTER_AUTH_SECRET=build-placeholder-secret-not-used-at-runtime \
    GOOGLE_CLIENT_ID=build.apps.googleusercontent.com \
    GOOGLE_CLIENT_SECRET=build-placeholder \
    STRIPE_SECRET_KEY=sk_test_build_placeholder \
    STRIPE_WEBHOOK_SECRET=whsec_build_placeholder \
    NEXT_TELEMETRY_DISABLED=1

COPY . .
RUN pnpm db:generate && pnpm build

# The seed and the scheduled upkeep as single files, so the running image can
# load the sample data and do its housekeeping.
RUN node scripts/bundle-seed.mjs

# Pin the migration tooling to exactly the versions the app was built with.
# `effect`, which the Prisma CLI pulls in, is raised past a high advisory in
# the version the CLI asks for (found by the image scan in CI); drop the
# override once the CLI asks for a fixed version itself. `mysql2`, unused here,
# is raised past a high advisory as in pnpm-workspace.yaml.
RUN mkdir /migrate && node -e '\
const v = (p) => require(`${p}/package.json`).version; \
require("fs").writeFileSync("/migrate/package.json", JSON.stringify({ \
  private: true, \
  dependencies: { prisma: v("prisma"), dotenv: v("dotenv") }, \
  overrides: { effect: "3.22.1", mysql2: "^3.25.0" } \
}))'

# ---- migrate: one-off `prisma migrate deploy` job --------------------------
FROM node:24-alpine@sha256:0b019592717d952c939500c73f855a8441f7b6d0b9ad4b4cdcaf086c7de477c4 AS migrate
# openssl: Prisma's schema engine links against it.
RUN apk add --no-cache openssl && apk upgrade --no-cache
ENV NODE_ENV=production
WORKDIR /opt/migrate
COPY --from=build /migrate/package.json ./package.json
# `prisma migrate deploy` needs the CLI and the schema engine. The dependencies
# the CLI pulls in for the studio UI (an embedded database and the React
# renderer and layout library) are deleted in the same layer; the CLI loads
# neither when it migrates.
RUN npm install --omit=dev --no-audit --no-fund \
    && npm cache clean --force \
    && rm -rf /root/.npm /tmp/* \
    && cd node_modules \
    && rm -rf @electric-sql react react-dom elkjs
# npm has done its work; its own dependencies are not shipped.
RUN rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx \
       /usr/local/bin/corepack /opt/yarn-* /usr/local/bin/yarn /usr/local/bin/yarnpkg
COPY prisma ./prisma
COPY prisma.config.ts ./prisma.config.ts
USER node
CMD ["./node_modules/.bin/prisma", "migrate", "deploy"]

# ---- app (default target) --------------------------------------------------
FROM node:24-alpine@sha256:0b019592717d952c939500c73f855a8441f7b6d0b9ad4b4cdcaf086c7de477c4 AS runner
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

# The certificate authority that signed the database's certificate. Node does not
# trust it by default, and the connection asks for a verified TLS connection.
# The checksum is of the bundle downloaded from this URL on 2026-12-10. When AWS
# rotates the bundle the build fails here; download the new file, check it
# against the AWS documentation, and replace the hash.
ADD --chmod=644 --checksum=sha256:90a6f1a7978a1b1b096dca6c57511ca48d3b8cf052f8e704baf358f34ea2f21b https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem /etc/ssl/rds-global-bundle.pem
ENV NODE_EXTRA_CA_CERTS=/etc/ssl/rds-global-bundle.pem

# The server runs on node alone. The package managers the base image bundles
# (npm, corepack, yarn) are removed so their dependencies are not shipped, and
# the system packages are brought to the latest fixed versions, which is what
# the image scan in CI asks for.
RUN apk upgrade --no-cache \
    && rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx \
       /usr/local/bin/corepack /opt/yarn-*  /usr/local/bin/yarn /usr/local/bin/yarnpkg

WORKDIR /app
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/seed.mjs ./seed.mjs
COPY --from=build --chown=node:node /app/maintenance.mjs ./maintenance.mjs
COPY --from=build --chown=node:node /app/payments-check.mjs ./payments-check.mjs

USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# Fargate (and other orchestrators) set HOSTNAME to the container's own name, which
# the server would try to listen on; the address to listen on is set here instead.
CMD ["sh", "-c", "HOSTNAME=0.0.0.0 exec node server.js"]

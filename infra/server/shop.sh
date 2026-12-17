#!/bin/sh
# Runs the shop on one machine: Postgres and the app as two containers on a
# private Docker network. The same script runs on the server (installed by
# compute/server.ts) and in `server/measure-memory.sh`, so what is measured is
# what is deployed.
#
#   shop.sh deploy         pull both images, migrate, (re)start the app
#   shop.sh start          start the database and the app from the images already here
#   shop.sh task CMD...    run one command in a one-off app container (the seed,
#                          the scheduled upkeep)
#
# Settings come from the environment, with the server's values as defaults:
#   SHOP_DIR       where database.env and app.env are       (/opt/shop)
#   DATA_DIR       where Postgres keeps its files           (/var/lib/shop/postgres)
#   APP_IMAGE      the app image                            (read from $SHOP_DIR/images)
#   MIGRATE_IMAGE  the migration image
#   REGISTRY       ECR registry to sign in to before pulling; empty means a local image
#   DB_MEMORY, APP_MEMORY, NODE_HEAP_MB   memory limits; see infra/README.md

set -eu

SHOP_DIR=${SHOP_DIR:-/opt/shop}
DATA_DIR=${DATA_DIR:-/var/lib/shop/postgres}
[ -f "$SHOP_DIR/images" ] && . "$SHOP_DIR/images"
DB_MEMORY=${DB_MEMORY:-256m}
APP_MEMORY=${APP_MEMORY:-384m}
NODE_HEAP_MB=${NODE_HEAP_MB:-256}
NETWORK=shop
LOG_OPTS="--log-opt max-size=10m --log-opt max-file=3"
# With LOG_GROUP (from $SHOP_DIR/images) the app's log goes to CloudWatch
# instead, where the failure alarms read it.
APP_LOG_OPTS=$LOG_OPTS
if [ -n "${LOG_GROUP:-}" ]; then
  APP_LOG_OPTS="--log-driver awslogs --log-opt awslogs-region=${LOG_REGION:?} --log-opt awslogs-group=$LOG_GROUP"
fi

network() {
  docker network inspect "$NETWORK" >/dev/null 2>&1 || docker network create "$NETWORK" >/dev/null
}

database() {
  docker container inspect shop-database >/dev/null 2>&1 && return 0
  case "$DATA_DIR" in /*) mkdir -p "$DATA_DIR" ;; esac
  # shared_buffers and max_connections are what keep Postgres small enough to
  # share one gigabyte with the app.
  docker run -d --name shop-database --network "$NETWORK" --restart unless-stopped \
    --memory "$DB_MEMORY" $LOG_OPTS \
    --env-file "$SHOP_DIR/database.env" \
    -v "$DATA_DIR:/var/lib/postgresql/data" \
    "${DB_IMAGE:-postgres:16-alpine}" \
    -c shared_buffers=64MB -c max_connections=30 -c work_mem=4MB \
    -c maintenance_work_mem=32MB -c effective_cache_size=192MB \
    -c wal_buffers=4MB -c max_wal_size=256MB >/dev/null
  for _ in $(seq 1 60); do
    docker exec shop-database pg_isready -U postgres -d clothing_store >/dev/null 2>&1 && return 0
    sleep 1
  done
  echo "The database did not become ready." >&2
  exit 1
}

app() {
  docker rm -f shop-app >/dev/null 2>&1 || true
  docker run -d --name shop-app --network "$NETWORK" --restart unless-stopped \
    --memory "$APP_MEMORY" $APP_LOG_OPTS \
    --env-file "$SHOP_DIR/app.env" \
    -e NODE_OPTIONS="--max-old-space-size=$NODE_HEAP_MB" \
    -p "${PUBLISH:-80:3000}" "$APP_IMAGE" >/dev/null
}

case "${1:-}" in
  deploy)
    if [ -n "${REGISTRY:-}" ]; then
      aws ecr get-login-password | docker login --username AWS --password-stdin "$REGISTRY"
    fi
    docker pull "$APP_IMAGE"
    docker pull "$MIGRATE_IMAGE"
    network
    database
    # The migration runs first; if it fails the running version is left alone.
    docker run --rm --network "$NETWORK" --memory 384m --env-file "$SHOP_DIR/app.env" "$MIGRATE_IMAGE"
    app
    docker image prune -f >/dev/null
    ;;
  start)
    network
    database
    app
    ;;
  task)
    shift
    docker run --rm --network "$NETWORK" --memory "$APP_MEMORY" $APP_LOG_OPTS \
      --env-file "$SHOP_DIR/app.env" \
      -e NODE_OPTIONS="--max-old-space-size=$NODE_HEAP_MB" \
      "$APP_IMAGE" "$@"
    ;;
  *)
    echo "usage: shop.sh deploy | start | task COMMAND..." >&2
    exit 2
    ;;
esac

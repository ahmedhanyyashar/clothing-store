#!/bin/sh
# Measures whether the app and Postgres fit one gigabyte, with the same
# script and limits the server uses (shop.sh). It builds nothing: pass the two
# images (`docker build .` and `docker build --target migrate .`).
#
#   APP_IMAGE=shop:app MIGRATE_IMAGE=shop:migrate sh infra/server/measure-memory.sh
#
# It starts the database and the app, loads the demo data, then browses the
# shop with 8 visitors for DURATION seconds while the scheduled upkeep runs
# twice, and prints the peak memory of each container. Exit 1 when the sum of
# the peaks, plus HOST_MB for the operating system and Docker, passes
# LIMIT_MB. Everything it starts is removed at the end.
set -eu

here=$(cd "$(dirname "$0")" && pwd)
: "${APP_IMAGE:?}" "${MIGRATE_IMAGE:?}"
DURATION=${DURATION:-60}
LIMIT_MB=${LIMIT_MB:-900}   # a t4g.micro shows about 900 MiB to the system
HOST_MB=${HOST_MB:-250}     # Amazon Linux 2023 with Docker and the SSM agent, assumed
work=$(mktemp -d)
export SHOP_DIR="$work" DATA_DIR=shop-measure-postgres APP_IMAGE MIGRATE_IMAGE PUBLISH=3000:3000
db_scheme=postgresql
db_password=measure
printf 'POSTGRES_USER=postgres\nPOSTGRES_PASSWORD=%s\nPOSTGRES_DB=clothing_store\n' "$db_password" > "$work/database.env"
cat > "$work/app.env" <<EOF
NODE_ENV=production
DATABASE_URL=${db_scheme}://postgres:${db_password}@shop-database:5432/clothing_store
NEXT_PUBLIC_APP_URL=http://localhost:3000
BETTER_AUTH_SECRET=measure-secret-measure-secret-measure-secret
SMTP_URL=smtp://localhost:1025
EMAIL_FROM=no-reply@example.com
GOOGLE_CLIENT_ID=x.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=x
STRIPE_SECRET_KEY=sk_test_x
STRIPE_WEBHOOK_SECRET=whsec_x
S3_BUCKET=measure-bucket
S3_REGION=eu-north-1
S3_PUBLIC_URL=https://example.com
EOF

cleanup() {
  docker rm -f shop-app shop-database >/dev/null 2>&1 || true
  docker network rm shop >/dev/null 2>&1 || true
  docker volume rm shop-measure-postgres >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT

cleanup_first() { docker rm -f shop-app shop-database >/dev/null 2>&1 || true; docker volume rm shop-measure-postgres >/dev/null 2>&1 || true; }
cleanup_first
docker network create shop >/dev/null 2>&1 || true

# deploy without a registry: migrate, start (images are local, so no pull)
sh "$here/shop.sh" start >/dev/null
docker run --rm --network shop --memory 384m --env-file "$work/app.env" "$MIGRATE_IMAGE" >/dev/null
sh "$here/shop.sh" task node seed.mjs >/dev/null
for _ in $(seq 1 60); do curl -fs http://localhost:3000/api/ready >/dev/null && break; sleep 2; done

peaks="$work/peaks"; : > "$peaks"
sample() {
  while :; do
    docker stats --no-stream --format '{{.Name}} {{.MemUsage}}' shop-app shop-database >> "$peaks" 2>/dev/null || true
  done
}
sample & sampler=$!

end=$(( $(date +%s) + DURATION ))
visitor() {
  while [ "$(date +%s)" -lt "$end" ]; do
    for path in / /shop "/shop?q=shirt" /about /sign-in /cart; do
      curl -s -o /dev/null "http://localhost:3000$path" || true
    done
  done
}
pids=""
for _ in 1 2 3 4 5 6 7 8; do visitor & pids="$pids $!"; done
# The upkeep runs beside the app, twice. It is too short for a sampler, so each
# run reports its own peak from its cgroup when it ends.
( sleep 10
  for _ in 1 2; do
    bytes=$(sh "$here/shop.sh" task sh -c 'node maintenance.mjs >/dev/null 2>&1; cat /sys/fs/cgroup/memory.peak' 2>/dev/null | tail -1)
    [ -n "$bytes" ] && awk -v b="$bytes" 'BEGIN{printf "upkeep %.1fMiB\n", b/1048576}' >> "$work/upkeep"
  done ) &
pids="$pids $!"
wait $pids || true
kill $sampler 2>/dev/null || true

to_mb() { awk '{v=$1; if (v ~ /GiB/) {sub(/GiB/,"",v); print v*1024} else if (v ~ /MiB/) {sub(/MiB/,"",v); print v} else if (v ~ /KiB/) {sub(/KiB/,"",v); print v/1024} else print 0}'; }
peak2() { awk '{print $2}' "$work/upkeep" 2>/dev/null | to_mb | sort -n | tail -1; }
peak() { grep "^$1 " "$peaks" | awk '{print $2}' | to_mb | sort -n | tail -1; }
app=$(peak shop-app); db=$(peak shop-database); up=$(peak2)
app=${app:-0}; db=${db:-0}; up=${up:-0}
total=$(awk -v a="$app" -v d="$db" -v u="$up" -v h="$HOST_MB" 'BEGIN{printf "%.0f", a+d+u+h}')
echo "app peak MiB:      $app (limit ${APP_MEMORY:-384m})"
echo "database peak MiB: $db (limit ${DB_MEMORY:-256m})"
echo "upkeep peak MiB:   $up"
echo "host assumed MiB:  $HOST_MB"
echo "total MiB:         $total of $LIMIT_MB"
[ "$total" -le "$LIMIT_MB" ] && echo "FIT" || { echo "DOES NOT FIT"; exit 1; }

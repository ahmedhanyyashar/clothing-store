// k6 run -e BASE_URL=https://<the site> scripts/load/browse.js
//
// What a visitor does most: the home page, the shop with a filter, a product
// page. Twenty visitors at once for two minutes; the run fails when more than
// 1% of requests fail or the slowest 5% take over a second and a half.
// Run it against a copy of the stack, never against a shop with real orders
// being placed.
import { check, sleep } from "k6"
import http from "k6/http"

export const options = {
  vus: 20,
  duration: "2m",
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<1500"],
  },
}

const base = __ENV.BASE_URL || "http://localhost:3000"

export default function browse() {
  for (const path of ["/", "/shop", "/shop?category=men"]) {
    const res = http.get(`${base}${path}`)
    check(res, {
      [`${path} is 200`]: (r) => r.status === 200,
    })
    sleep(1)
  }
  const shop = http.get(`${base}/shop`)
  const link = shop.body.match(
    /href="(\/products\/[^"?#]+)"/
  )
  if (link) {
    const res = http.get(`${base}${link[1]}`)
    check(res, {
      "a product page is 200": (r) => r.status === 200,
    })
  }
  sleep(1)
}

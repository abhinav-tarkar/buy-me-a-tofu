// k6 load test: anonymous browsing (homepage, explore, creator pages, health).
// Usage:
//   k6 run -e BASE_URL=https://staging.example.com -e TARGET=1k load-tests/browse.js
// TARGET: smoke | 1k | 5k | 10k | 100k  (peak concurrent virtual users)
// Run ONLY against infrastructure you own. Never load-test production gateways.
import http from "k6/http";
import { check, sleep, group } from "k6";
import { Rate, Trend } from "k6/metrics";

const BASE_URL = __ENV.BASE_URL || "http://localhost:3000";
const CREATORS = (__ENV.CREATORS || "demo").split(",");
const TARGETS = { smoke: 10, "1k": 1000, "5k": 5000, "10k": 10000, "100k": 100000 };
const peak = TARGETS[__ENV.TARGET || "smoke"] || 10;

export const errors = new Rate("errors");
export const profileTTFB = new Trend("profile_ttfb", true);

export const options = {
  scenarios: {
    browse: {
      executor: "ramping-vus",
      startVUs: 0,
      stages: [
        { duration: "2m", target: Math.ceil(peak * 0.25) },
        { duration: "3m", target: peak },
        { duration: "5m", target: peak },
        { duration: "2m", target: 0 },
      ],
      gracefulRampDown: "30s",
    },
  },
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<800", "p(99)<2000"],
    profile_ttfb: ["p(95)<500"],
    errors: ["rate<0.01"],
  },
  discardResponseBodies: true,
};

export default function browse() {
  group("homepage", () => {
    const r = http.get(`${BASE_URL}/`, { tags: { page: "home" } });
    errors.add(!check(r, { "home 200": (res) => res.status === 200 }));
  });
  sleep(Math.random() * 3 + 1);

  group("explore", () => {
    const r = http.get(`${BASE_URL}/explore?page=${1 + Math.floor(Math.random() * 3)}`, { tags: { page: "explore" } });
    errors.add(!check(r, { "explore 200": (res) => res.status === 200 }));
  });
  sleep(Math.random() * 3 + 1);

  group("creator page", () => {
    const u = CREATORS[Math.floor(Math.random() * CREATORS.length)];
    const r = http.get(`${BASE_URL}/${u}`, { tags: { page: "profile" } });
    profileTTFB.add(r.timings.waiting);
    errors.add(!check(r, { "profile 200": (res) => res.status === 200 }));
  });
  sleep(Math.random() * 5 + 2);
}

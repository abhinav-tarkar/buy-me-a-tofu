// k6 load test: contribution creation (order creation path) against STAGING
// with Razorpay TEST keys or a gateway mock. Measures our API + DB, and
// verifies idempotency under concurrency (same key twice -> same reference).
//   k6 run -e BASE_URL=https://staging.example.com -e CREATOR=demo -e RATE=50 load-tests/contribute.js
// Razorpay rate-limits order creation; for >50 req/s point the staging
// creator at the mock gateway described in docs/LOAD_TESTING.md.
import http from "k6/http";
import { check } from "k6";
import { uuidv4 } from "https://jslib.k6.io/k6-utils/1.4.0/index.js";

const BASE_URL = __ENV.BASE_URL || "http://localhost:3000";
const CREATOR = __ENV.CREATOR || "demo";
const RATE = Number(__ENV.RATE || 10);

export const options = {
  scenarios: {
    contributions: { executor: "constant-arrival-rate", rate: RATE, timeUnit: "1s", duration: "5m", preAllocatedVUs: RATE * 2, maxVUs: RATE * 10 },
  },
  thresholds: { http_req_failed: ["rate<0.02"], "http_req_duration{name:create}": ["p(95)<1500"] },
};

export default function contribute() {
  const key = uuidv4();
  const body = JSON.stringify({ username: CREATOR, amountPaise: 2000, supporterName: "Load Test", message: "", isAnonymous: false, idempotencyKey: key });
  const params = { headers: { "Content-Type": "application/json", Origin: BASE_URL }, tags: { name: "create" } };
  const a = http.post(`${BASE_URL}/api/contributions`, body, params);
  const b = http.post(`${BASE_URL}/api/contributions`, body, params); // duplicate submit
  check(a, { "created or rate limited": (r) => r.status === 201 || r.status === 429 });
  if (a.status === 201 && b.status === 201) {
    check(b, { "idempotent: same reference": (r) => r.json("reference") === a.json("reference") });
  }
}

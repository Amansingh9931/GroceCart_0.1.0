import http from "k6/http";
import { check, sleep } from "k6";
import { Trend } from "k6/metrics";

const orderLatency = new Trend("order_request_duration", true);
const baseUrl = __ENV.BASE_URL || "http://127.0.0.1:8000";
const token = __ENV.AUTH_TOKEN || "";

export const options = {
  stages: [
    { duration: "30s", target: 20 },
    { duration: "60s", target: 50 },
    { duration: "30s", target: 0 },
  ],
  thresholds: {
    http_req_failed: ["rate<0.01"],
    order_request_duration: ["p(95)<500"],
  },
};

export default function () {
  const response = http.get(`${baseUrl}/api/order/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  orderLatency.add(response.timings.duration);
  check(response, {
    "order request succeeds": (result) => result.status === 200,
  });
  sleep(1);
}

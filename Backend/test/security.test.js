import test from "node:test";
import assert from "node:assert/strict";
import { validateAuthPayload } from "../Middleware/security.js";

test("validateAuthPayload rejects malformed emails", () => {
  const req = { body: { email: "not-an-email", password: "secret12" }, path: "/signin" };
  let statusCode;
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(payload) {
      assert.equal(payload.success, false);
    },
  };

  validateAuthPayload(req, res, () => assert.fail("validation should stop"));
  assert.equal(statusCode, 400);
});

test("validateAuthPayload normalizes email and accepts a valid payload", () => {
  const req = { body: { email: "  USER@Example.COM ", password: "secret12" }, path: "/signin" };
  const res = {};
  let called = false;

  validateAuthPayload(req, res, () => {
    called = true;
  });

  assert.equal(called, true);
  assert.equal(req.body.email, "user@example.com");
});

test("validateAuthPayload rejects short passwords", () => {
  const req = { body: { email: "user@example.com", password: "short" }, path: "/signin" };
  let statusCode;
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json() {},
  };

  validateAuthPayload(req, res, () => assert.fail("validation should stop"));
  assert.equal(statusCode, 400);
});

import test from "node:test";
import assert from "node:assert/strict";
import {
  validateAuthPayload,
  validateDeliveryPayload,
  validateEmailPayload,
  validateObjectIdPayload,
} from "../Middleware/security.js";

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

test("validateEmailPayload normalizes reset email", () => {
  const req = { body: { email: "  USER@Example.COM " } };
  let called = false;

  validateEmailPayload(req, {}, () => {
    called = true;
  });

  assert.equal(called, true);
  assert.equal(req.body.email, "user@example.com");
});

test("validateDeliveryPayload rejects malformed order ids", () => {
  const req = { body: { orderId: "not-an-id" }, path: "/accept-order" };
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

  validateDeliveryPayload(req, res, () => assert.fail("validation should stop"));
  assert.equal(statusCode, 400);
});

test("validateDeliveryPayload requires a six-digit OTP for delivery completion", () => {
  const req = {
    body: { orderId: "507f1f77bcf86cd799439011", otp: "12ab" },
    path: "/mark-delivered",
  };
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

  validateDeliveryPayload(req, res, () => assert.fail("validation should stop"));
  assert.equal(statusCode, 400);
});

test("validateObjectIdPayload validates route params", () => {
  const req = { body: {}, params: { orderId: "507f1f77bcf86cd799439011" } };
  let called = false;

  validateObjectIdPayload("orderId")(req, {}, () => {
    called = true;
  });

  assert.equal(called, true);
});

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import crypto from "crypto";
import OrderModel from "../Models/OrderModel.js";
import UserModel from "../Models/UserModel.js";
import { razorpayWebhook } from "../Controllers/orderController.js";

let mongo;

before(async () => {
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(mongo.getUri("grocecart-payment-test"));
});

after(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

test("duplicate Razorpay webhooks are idempotent", async () => {
  process.env.RAZORPAY_WEBHOOK_SECRET = "test-secret";
  await OrderModel.deleteMany({});
  await UserModel.deleteMany({});
  const user = await UserModel.create({
    name: "Payment User",
    email: "payment@example.com",
    password: "hashed",
  });
  const order = await OrderModel.create({
    userId: user._id,
    items: [],
    amount: 100,
    subtotal: 100,
    deliveryFee: 0,
    addressId: new mongoose.Types.ObjectId(),
    deliveryAddress: {
      firstName: "Pay",
      lastName: "User",
      email: user.email,
      phone: "9999999999",
      street: "1 Road",
      city: "City",
      state: "State",
      zipcode: "123456",
      country: "India",
      mapDetails: { latitude: 12, longitude: 77 },
    },
    status: "Placed",
    paymentMethod: "RAZORPAY",
    paymentProvider: "Razorpay",
    paymentStatus: "Pending",
    payment: false,
    date: new Date(),
  });
  const payload = {
    event: "payment.captured",
    payload: { payment: { entity: { notes: { orderId: order._id.toString() } } } },
  };
  const rawBody = Buffer.from(JSON.stringify(payload));
  const signature = crypto.createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET).update(rawBody).digest("hex");
  const invoke = () => new Promise((resolve) => {
    const req = { headers: { "x-razorpay-signature": signature }, rawBody };
    const res = {
      statusCode: 200,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(body) {
        resolve({ statusCode: this.statusCode, body });
      },
    };
    razorpayWebhook(req, res);
  });

  await invoke();
  await invoke();
  const updated = await OrderModel.findById(order._id);
  assert.equal(updated.paymentStatus, "Paid");
  assert.equal(updated.payment, true);
  assert.equal(updated.webhookEventIds.filter((id) => id === "payment.captured").length, 1);
});

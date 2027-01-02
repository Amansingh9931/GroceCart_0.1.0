import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import OrderModel from "../Models/OrderModel.js";
import StoreModel from "../Models/StoreModel.js";
import UserModel from "../Models/UserModel.js";
import { getStoreDashboard } from "../Controllers/darkStoreController.js";

let mongo;

before(async () => {
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(mongo.getUri("grocecart-dark-store-test"));
});

after(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

const invokeDashboard = (user) => new Promise((resolve) => {
  const req = { user };
  const res = {
    json(payload) {
      resolve(payload);
    },
  };
  getStoreDashboard(req, res);
});

test("dark store employee sees only their own assigned tasks", async () => {
  await Promise.all([
    OrderModel.deleteMany({}),
    StoreModel.deleteMany({}),
    UserModel.deleteMany({}),
  ]);

  const store = await StoreModel.create({
    name: "Phase 4 Store",
    code: "PHASE4",
    address: "Test",
  });
  const employee = await UserModel.create({
    name: "Picker",
    email: "phase4-picker@example.com",
    password: "hashed",
    role: "darkStoreEmployee",
    status: "active",
    storeId: store._id,
  });
  const otherEmployee = await UserModel.create({
    name: "Other Picker",
    email: "phase4-other@example.com",
    password: "hashed",
    role: "darkStoreEmployee",
    status: "active",
    storeId: store._id,
  });
  const baseOrder = {
    amount: 100,
    subtotal: 100,
    deliveryFee: 0,
    addressId: new mongoose.Types.ObjectId(),
    deliveryAddress: {
      firstName: "Test",
      lastName: "Customer",
      email: "customer@example.com",
      phone: "9999999999",
      street: "Test",
      city: "Test",
      state: "Test",
      zipcode: "123456",
      country: "India",
      mapDetails: { latitude: 12.9, longitude: 77.6 },
    },
    paymentMethod: "COD",
    payment: false,
    date: new Date(),
    storeId: store._id,
  };
  await OrderModel.create([
    { ...baseOrder, userId: employee._id, pickerId: employee._id, status: "Picking", items: [] },
    { ...baseOrder, userId: otherEmployee._id, pickerId: otherEmployee._id, status: "Picking", items: [] },
  ]);

  const result = await invokeDashboard({
    id: employee._id,
    role: "darkStoreEmployee",
    storeId: store._id,
  });

  assert.equal(result.success, true);
  assert.equal(result.tasks.length, 1);
  assert.equal(String(result.tasks[0].pickerId), String(employee._id));
});

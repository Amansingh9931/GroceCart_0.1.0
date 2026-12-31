import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import ProductModel from "../Models/ProductModel.js";
import AddressModel from "../Models/AddressModel.js";
import UserModel from "../Models/UserModel.js";
import OrderModel from "../Models/OrderModel.js";
import StoreModel from "../Models/StoreModel.js";
import InventoryModel from "../Models/InventoryModel.js";
import { placeOrder } from "../Controllers/orderController.js";
import { markDelivered } from "../Controllers/deliveryController.js";

let mongo;

before(async () => {
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(mongo.getUri("grocecart-test"));
});

after(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

const invokePlaceOrder = (body, userId) => new Promise((resolve) => {
  const req = { body, user: { id: userId } };
  const res = {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      resolve({ statusCode: this.statusCode, body: payload });
    },
  };
  placeOrder(req, res);
});

test("concurrent checkout for the last unit creates only one order", async () => {
  await Promise.all([
    ProductModel.deleteMany({}),
    AddressModel.deleteMany({}),
    UserModel.deleteMany({}),
    OrderModel.deleteMany({}),
    StoreModel.deleteMany({}),
    InventoryModel.deleteMany({}),
  ]);

  const user = await UserModel.create({
    name: "Test User",
    email: "order-test@example.com",
    password: "hashed",
    role: "user",
    status: "active",
  });
  const product = await ProductModel.create({
    name: "Last Unit",
    description: "Test product",
    price: 25,
    imageUrl: ["test.jpg"],
    stock: 1,
  });
  const store = await StoreModel.create({
    name: "Test Store",
    code: "TEST",
    address: "Test",
  });
  await InventoryModel.create({
    storeId: store._id,
    productId: product._id,
    onHand: 1,
    reserved: 0,
  });
  const address = await AddressModel.create({
    userId: user._id,
    firstName: "Test",
    lastName: "User",
    email: user.email,
    phone: "9999999999",
    street: "1 Test Road",
    city: "Test City",
    state: "Test State",
    zipcode: "123456",
    country: "India",
    mapDetails: { latitude: 12.9, longitude: 77.6 },
  });

  const body = {
    addressId: address._id,
    items: [{ productId: product._id, quantity: 1 }],
  };

  const results = await Promise.all([
    invokePlaceOrder(body, user._id),
    invokePlaceOrder(body, user._id),
  ]);

  assert.equal(results.filter((result) => result.statusCode === 201).length, 1);
  assert.equal(results.filter((result) => result.statusCode === 409).length, 1);
  assert.equal(await OrderModel.countDocuments({ userId: user._id }), 1);
  assert.equal((await ProductModel.findById(product._id)).stock, 0);
});

const invokeMarkDelivered = (orderId, agentId) => new Promise((resolve) => {
  const req = { body: { orderId }, user: { id: agentId } };
  const res = {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      resolve({ statusCode: this.statusCode, body: payload });
    },
  };
  markDelivered(req, res);
});

test("repeated delivery completion pays commission only once", async () => {
  await ProductModel.deleteMany({});
  await AddressModel.deleteMany({});
  await UserModel.deleteMany({});
  await OrderModel.deleteMany({});

  const agent = await UserModel.create({
    name: "Delivery Agent",
    email: "agent-test@example.com",
    password: "hashed",
    role: "deliveryBoy",
    status: "active",
  });
  const customer = await UserModel.create({
    name: "Customer",
    email: "customer-test@example.com",
    password: "hashed",
    role: "user",
    status: "active",
  });
  const order = await OrderModel.create({
    userId: customer._id,
    items: [],
    amount: 100,
    subtotal: 100,
    deliveryFee: 0,
    addressId: new mongoose.Types.ObjectId(),
    deliveryAddress: {
      firstName: "Test",
      lastName: "User",
      email: customer.email,
      phone: "9999999999",
      street: "1 Test Road",
      city: "Test City",
      state: "Test State",
      zipcode: "123456",
      country: "India",
      mapDetails: { latitude: 12.9, longitude: 77.6 },
    },
    status: "Out for Delivery",
    statusHistory: [],
    paymentMethod: "COD",
    payment: false,
    deliveryAgentId: agent._id,
    date: new Date(),
  });

  await invokeMarkDelivered(order._id, agent._id);
  await invokeMarkDelivered(order._id, agent._id);

  const updatedAgent = await UserModel.findById(agent._id);
  assert.equal(updatedAgent.totalEarnings, 5);
  assert.equal(updatedAgent.totalDeliveries, 1);
  assert.equal((await OrderModel.findById(order._id)).commissionPaid, true);
});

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
import { cancelOrder, placeOrder } from "../Controllers/orderController.js";
import { acceptOrder, markDelivered } from "../Controllers/deliveryController.js";

let mongo;

before(async () => {
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(mongo.getUri("grocecart-test"));
  await OrderModel.init();
});

after(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

const invokePlaceOrder = (body, userId, headers = {}) => new Promise((resolve) => {
  const req = { body, headers, user: { id: userId } };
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

  assert.equal(results.filter((result) => result.statusCode === 201).length, 1, JSON.stringify(results));
  assert.equal(results.filter((result) => result.statusCode === 409).length, 1);
  assert.equal(await OrderModel.countDocuments({ userId: user._id }), 1);
  assert.equal((await ProductModel.findById(product._id)).stock, 0);
});

test("same idempotency key creates only one order", async () => {
  await Promise.all([
    ProductModel.deleteMany({}),
    AddressModel.deleteMany({}),
    UserModel.deleteMany({}),
    OrderModel.deleteMany({}),
    StoreModel.deleteMany({}),
    InventoryModel.deleteMany({}),
  ]);

  const user = await UserModel.create({
    name: "Idempotent User",
    email: "idempotent-test@example.com",
    password: "hashed",
    role: "user",
    status: "active",
  });
  const product = await ProductModel.create({
    name: "Idempotent Product",
    description: "Test product",
    price: 25,
    imageUrl: [],
    stock: 5,
  });
  const store = await StoreModel.create({
    name: "Idempotent Store",
    code: "IDEMPOTENT",
    address: "Test",
  });
  await InventoryModel.create({
    storeId: store._id,
    productId: product._id,
    onHand: 5,
    reserved: 0,
  });
  const address = await AddressModel.create({
    userId: user._id,
    firstName: "Idempotent",
    lastName: "User",
    email: user.email,
    phone: "9999999999",
    street: "Test",
    city: "Test",
    state: "Test",
    zipcode: "123456",
    country: "India",
    mapDetails: { latitude: 12.9, longitude: 77.6 },
  });
  const body = {
    addressId: address._id,
    items: [{ productId: product._id, quantity: 1 }],
  };

  const results = await Promise.all([
    invokePlaceOrder(body, user._id, { "x-idempotency-key": "double-click-key" }),
    invokePlaceOrder(body, user._id, { "x-idempotency-key": "double-click-key" }),
  ]);

  assert.equal(results.filter((result) => result.statusCode === 201).length, 1);
  assert.equal(results.filter((result) => result.statusCode === 200).length, 1);
  assert.equal(await OrderModel.countDocuments({ userId: user._id }), 1);
});

test("100 parallel buyers can order only 10 available units", async () => {
  await Promise.all([
    ProductModel.deleteMany({}),
    AddressModel.deleteMany({}),
    UserModel.deleteMany({}),
    OrderModel.deleteMany({}),
    StoreModel.deleteMany({}),
    InventoryModel.deleteMany({}),
  ]);

  const users = await UserModel.insertMany(
    Array.from({ length: 100 }, (_, index) => ({
      name: `Buyer ${index}`,
      email: `buyer-${index}@example.com`,
      password: "hashed",
      role: "user",
      status: "active",
    }))
  );
  const product = await ProductModel.create({
    name: "Scarce Product",
    description: "Test product",
    price: 10,
    imageUrl: [],
    stock: 10,
  });
  const store = await StoreModel.create({
    name: "Load Store",
    code: "LOAD",
    address: "Test",
  });
  await InventoryModel.create({
    storeId: store._id,
    productId: product._id,
    onHand: 10,
    reserved: 0,
  });
  const addresses = await AddressModel.insertMany(
    users.map((user) => ({
      userId: user._id,
      firstName: "Parallel",
      lastName: "Buyer",
      email: user.email,
      phone: "9999999999",
      street: "Test",
      city: "Test",
      state: "Test",
      zipcode: "123456",
      country: "India",
      mapDetails: { latitude: 12.9, longitude: 77.6 },
    }))
  );

  const results = await Promise.all(
    users.map((user, index) =>
      invokePlaceOrder({
        addressId: addresses[index]._id,
        items: [{ productId: product._id, quantity: 1 }],
      }, user._id)
    )
  );

  assert.equal(results.filter((result) => result.statusCode === 201).length, 10);
  assert.equal(results.filter((result) => result.statusCode === 409).length, 90);
  assert.equal(await OrderModel.countDocuments({}), 10);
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

const invokeCancelOrder = (orderId, userId) => new Promise((resolve) => {
  const req = {
    params: { orderId },
    body: {},
    user: { id: userId },
  };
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
  cancelOrder(req, res);
});

const invokeAcceptOrder = (orderId, agentId) => new Promise((resolve) => {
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
  acceptOrder(req, res);
});

test("cancel and double cancel restock exactly once", async () => {
  await Promise.all([
    ProductModel.deleteMany({}),
    UserModel.deleteMany({}),
    OrderModel.deleteMany({}),
    StoreModel.deleteMany({}),
    InventoryModel.deleteMany({}),
  ]);

  const user = await UserModel.create({
    name: "Cancel User",
    email: "cancel-test@example.com",
    password: "hashed",
    role: "user",
    status: "active",
  });
  const product = await ProductModel.create({
    name: "Restock Test",
    description: "Test product",
    price: 20,
    imageUrl: [],
    stock: 4,
  });
  const store = await StoreModel.create({
    name: "Cancel Store",
    code: "CANCEL",
    address: "Test",
  });
  await InventoryModel.create({
    storeId: store._id,
    productId: product._id,
    onHand: 4,
    reserved: 2,
  });
  const order = await OrderModel.create({
    userId: user._id,
    storeId: store._id,
    items: [{
      productId: product._id,
      name: product.name,
      quantity: 2,
      unitPrice: product.price,
      lineTotal: 40,
    }],
    amount: 50,
    subtotal: 40,
    deliveryFee: 10,
    addressId: new mongoose.Types.ObjectId(),
    deliveryAddress: {
      firstName: "Cancel",
      lastName: "User",
      email: user.email,
      phone: "9999999999",
      street: "Test",
      city: "Test",
      state: "Test",
      zipcode: "123456",
      country: "India",
      mapDetails: { latitude: 12.9, longitude: 77.6 },
    },
    status: "Placed",
    paymentMethod: "COD",
    payment: false,
    date: new Date(),
  });

  const first = await invokeCancelOrder(order._id, user._id);
  const second = await invokeCancelOrder(order._id, user._id);
  const restockedProduct = await ProductModel.findById(product._id);
  const inventory = await InventoryModel.findOne({ storeId: store._id, productId: product._id });

  assert.equal(first.statusCode, 200, JSON.stringify(first));
  assert.equal(second.statusCode, 409);
  assert.equal(restockedProduct.stock, 6);
  assert.equal(inventory.reserved, 0);
  assert.equal((await OrderModel.findById(order._id)).reservationReleased, true);
});

test("two riders cannot accept the same order", async () => {
  await Promise.all([
    UserModel.deleteMany({}),
    OrderModel.deleteMany({}),
  ]);
  const customer = await UserModel.create({
    name: "Order Customer",
    email: "rider-race-customer@example.com",
    password: "hashed",
    role: "user",
    status: "active",
  });
  const riders = await UserModel.insertMany([
    {
      name: "Rider One",
      email: "rider-one@example.com",
      password: "hashed",
      role: "deliveryBoy",
      status: "active",
    },
    {
      name: "Rider Two",
      email: "rider-two@example.com",
      password: "hashed",
      role: "deliveryBoy",
      status: "active",
    },
  ]);
  const order = await OrderModel.create({
    userId: customer._id,
    items: [],
    amount: 100,
    subtotal: 100,
    deliveryFee: 0,
    addressId: new mongoose.Types.ObjectId(),
    deliveryAddress: {
      firstName: "Test",
      lastName: "Customer",
      email: customer.email,
      phone: "9999999999",
      street: "Test",
      city: "Test",
      state: "Test",
      zipcode: "123456",
      country: "India",
      mapDetails: { latitude: 12.9, longitude: 77.6 },
    },
    status: "Packed",
    paymentMethod: "COD",
    payment: false,
    date: new Date(),
  });

  const results = await Promise.all(riders.map((rider) => invokeAcceptOrder(order._id, rider._id)));
  assert.equal(results.filter((result) => result.statusCode === 200).length, 1);
  assert.equal(results.filter((result) => result.statusCode === 409).length, 1);
});

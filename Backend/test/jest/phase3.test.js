import { test, expect } from "@jest/globals";
import express from "express";
import request from "supertest";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import bcrypt from "bcryptjs";

import adminAuth from "../../Middleware/adminAuth.js";
import deliveryAuth from "../../Middleware/deliveryAuth.js";
import UserModel from "../../Models/UserModel.js";
import PasswordResetTokenModel from "../../Models/PasswordResetTokenModel.js";
import { resetPassword } from "../../Controllers/userController.js";

process.env.JWT_SECRET = "phase3-test-secret";

const app = express();
app.use(express.json());
app.get("/admin", adminAuth, (req, res) => res.json({ success: true }));
app.get("/delivery", deliveryAuth, (req, res) => res.json({ success: true }));

const tokenFor = (user) =>
  jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET);

test("role access rejects a customer from admin and delivery routes", async () => {
  const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(mongo.getUri("phase3-role-test"));

  try {
    const customer = await UserModel.create({
      name: "Customer",
      email: "customer-role@example.com",
      password: "hashed",
      role: "user",
      status: "active",
    });
    const token = tokenFor(customer);

    const adminResponse = await request(app)
      .get("/admin")
      .set("Authorization", `Bearer ${token}`);
    const deliveryResponse = await request(app)
      .get("/delivery")
      .set("Authorization", `Bearer ${token}`);

    expect(adminResponse.status).toBe(403);
    expect(deliveryResponse.status).toBe(403);
  } finally {
    await mongoose.disconnect();
    await mongo.stop();
  }
}, 30000);

test("password reset replaces the password and consumes the reset token", async () => {
  const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(mongo.getUri("phase3-reset-test"));

  try {
    const user = await UserModel.create({
      name: "Reset User",
      email: "reset-user@example.com",
      password: await bcrypt.hash("old-password", 10),
      role: "user",
      status: "active",
    });
    const rawToken = "reset-token";
    const tokenHash = (await import("node:crypto")).createHash("sha256").update(rawToken).digest("hex");
    await PasswordResetTokenModel.create({
      userId: user._id,
      tokenHash,
      expiresAt: new Date(Date.now() + 60_000),
    });

    const resetApp = express();
    resetApp.use(express.json());
    resetApp.post("/reset", (req, res) => resetPassword(req, res));

    const response = await request(resetApp)
      .post("/reset")
      .send({ token: rawToken, password: "new-password" });

    expect(response.status).toBe(200);
    const updated = await UserModel.findById(user._id);
    expect(await bcrypt.compare("new-password", updated.password)).toBe(true);
    expect(await PasswordResetTokenModel.countDocuments({ userId: user._id })).toBe(0);
  } finally {
    await mongoose.disconnect();
    await mongo.stop();
  }
}, 30000);

import mongoose from "mongoose";
import StoreModel from "../Models/StoreModel.js";
import InventoryModel from "../Models/InventoryModel.js";
import BatchModel from "../Models/BatchModel.js";
import StockMovementModel from "../Models/StockMovementModel.js";
import OrderModel from "../Models/OrderModel.js";
import UserModel from "../Models/UserModel.js";
import { assignLeastBusyPicker, deductForPacking } from "../Services/darkStoreService.js";
import { transitionOrder } from "../Services/orderStateService.js";

export const getStoreDashboard = async (req, res) => {
  const storeId = req.user.storeId;
  const employeeRole = ["picker", "darkStoreEmployee"].includes(req.user.role);
  if (employeeRole) {
    const tasks = await OrderModel.find({
      storeId,
      pickerId: req.user.id,
      status: { $in: ["Picking", "Packed"] },
    }).sort({ createdAt: 1 });
    return res.json({ success: true, tasks, role: req.user.role });
  }
  const [orders, inventory, pickers, expiring] = await Promise.all([
    OrderModel.find({ storeId, status: { $in: ["Placed", "Confirmed", "Picking", "Packed", "Assigned"] } }).sort({ createdAt: 1 }),
    InventoryModel.find({ storeId }).populate("productId", "name"),
    UserModel.find({
      storeId,
      role: { $in: ["picker", "darkStoreEmployee"] },
      status: "active",
    }).select("name shiftActive role"),
    BatchModel.find({ storeId, expiryDate: { $lte: new Date(Date.now() + 7 * 86400000) } }).populate("productId", "name"),
  ]);
  res.json({
    success: true,
    orders,
    inventory,
    lowStock: inventory.filter((item) => item.onHand - item.reserved <= item.reorderLevel),
    expiring,
    pickers,
  });
};

export const receiveStock = async (req, res) => {
  const session = await mongoose.startSession();
  try {
    const { productId, quantity, batchNumber, expiryDate, binLocation } = req.body;
    const amount = Number(quantity);
    if (!mongoose.isValidObjectId(productId) || !Number.isInteger(amount) || amount <= 0) {
      return res.status(400).json({ success: false, message: "Invalid stock receipt" });
    }
    await session.withTransaction(async () => {
      const inventory = await InventoryModel.findOneAndUpdate(
        { storeId: req.user.storeId, productId },
        { $inc: { onHand: amount }, ...(binLocation ? { $set: { binLocation } } : {}) },
        { upsert: true, new: true, session, setDefaultsOnInsert: true }
      );
      const [batch] = await BatchModel.create([{
        storeId: req.user.storeId, productId, batchNumber: batchNumber || `RCV-${Date.now()}`,
        expiryDate: expiryDate ? new Date(expiryDate) : null, quantity: amount,
      }], { session });
      await StockMovementModel.create([{ storeId: req.user.storeId, productId, batchId: batch._id,
        type: "receive", quantity: amount, reason: "Stock received", createdBy: req.user.id }], { session });
    });
    res.json({ success: true, message: "Stock received" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  } finally {
    await session.endSession();
  }
};

export const setShift = async (req, res) => {
  const active = Boolean(req.body.active);
  await UserModel.findByIdAndUpdate(req.user.id, { shiftActive: active });
  res.json({ success: true, shiftActive: active });
};

export const assignOrder = async (req, res) => {
  const session = await mongoose.startSession();
  try {
    let order;
    await session.withTransaction(async () => {
      const pickerId = req.body.pickerId || await assignLeastBusyPicker(req.user.storeId, session);
      const picker = await UserModel.findOne({
        _id: pickerId,
        role: { $in: ["picker", "darkStoreEmployee"] },
        storeId: req.user.storeId,
        status: "active",
        shiftActive: true,
      }).session(session);
      if (!picker) throw new Error("PICKER_UNAVAILABLE");
      order = await OrderModel.findOneAndUpdate(
        { _id: req.params.orderId, storeId: req.user.storeId, status: "Confirmed" },
        { $set: { pickerId, packingStartedAt: new Date() } },
        { new: true, session }
      );
      if (!order) throw new Error("ORDER_NOT_CONFIRMABLE");
      await transitionOrder({ orderId: order._id, to: "Picking", changedBy: req.user.id, reason: "Assigned to picker", actorRole: "admin", session });
    });
    res.json({ success: true, order });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  } finally {
    await session.endSession();
  }
};

export const packOrder = async (req, res) => {
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(() => deductForPacking({
      orderId: req.params.orderId,
      storeId: req.user.storeId,
      pickerId: req.user.id,
      session,
    }));
    res.json({ success: true, message: "Order packed" });
  } catch (error) {
    res.status(409).json({ success: false, message: error.message });
  } finally {
    await session.endSession();
  }
};

export const reportMissingItems = async (req, res) => {
  await OrderModel.updateOne(
    { _id: req.params.orderId, storeId: req.user.storeId, pickerId: req.user.id, status: "Picking" },
    { $push: { missingItems: req.body } }
  );
  res.json({ success: true, message: "Missing item reported" });
};

export const createStoreStaff = async (req, res) => {
  const { name, email, password, role, storeId } = req.body;
  if (!["storeManager", "picker", "darkStoreManager", "darkStoreEmployee"].includes(role)) {
    return res.status(400).json({ message: "Invalid store role" });
  }
  const store = await StoreModel.findById(storeId);
  if (!store) return res.status(404).json({ message: "Store not found" });
  const bcrypt = (await import("bcryptjs")).default;
  const user = await UserModel.create({
    name, email: String(email).toLowerCase().trim(), password: await bcrypt.hash(password, 12),
    role, storeId, status: "active", authProvider: "manual",
  });
  res.status(201).json({ success: true, user: { _id: user._id, name, email: user.email, role, storeId } });
};

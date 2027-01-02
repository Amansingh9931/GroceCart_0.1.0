import mongoose from "mongoose";
import InventoryModel from "../Models/InventoryModel.js";
import BatchModel from "../Models/BatchModel.js";
import StockMovementModel from "../Models/StockMovementModel.js";
import OrderModel from "../Models/OrderModel.js";
import UserModel from "../Models/UserModel.js";
import { transitionOrder } from "./orderStateService.js";
import { enqueueRiderAssignment } from "./queueService.js";

export const assignLeastBusyPicker = async (storeId, session) => {
  const pickers = await UserModel.find({
    role: { $in: ["picker", "darkStoreEmployee"] },
    storeId,
    status: "active",
    shiftActive: true,
  })
    .select("_id")
    .lean()
    .session(session);
  if (!pickers.length) throw new Error("NO_PICKER_AVAILABLE");

  const counts = await Promise.all(pickers.map(async (picker) =>
    OrderModel.countDocuments({ pickerId: picker._id, status: { $in: ["Picking", "Packed"] } }).session(session)
  ));
  const leastBusy = pickers[counts.indexOf(Math.min(...counts))];
  return leastBusy._id;
};

export const deductForPacking = async ({ orderId, storeId, pickerId, session }) => {
  const order = await OrderModel.findOne({ _id: orderId, storeId, pickerId, status: "Picking" }).session(session);
  if (!order) throw new Error("ORDER_NOT_ASSIGNED");

  for (const item of order.items) {
    let remaining = item.quantity;
    const batches = await BatchModel.find({
      storeId, productId: item.productId, quantity: { $gt: 0 },
    }).sort({ expiryDate: 1, receivedAt: 1 }).session(session);

    for (const batch of batches) {
      if (remaining === 0) break;
      const deducted = Math.min(remaining, batch.quantity);
      await BatchModel.updateOne(
        { _id: batch._id, quantity: { $gte: deducted } },
        { $inc: { quantity: -deducted } },
        { session }
      );
      remaining -= deducted;
      await StockMovementModel.create([{
        storeId, productId: item.productId, batchId: batch._id,
        type: "packing-deduct", quantity: deducted,
        orderId, reason: "Packed with earliest expiry", createdBy: pickerId,
      }], { session });
    }
    if (remaining > 0) throw new Error("INSUFFICIENT_BATCH_STOCK");
  }
  await transitionOrder({ orderId, to: "Packed", changedBy: pickerId, reason: "Packing completed", actorRole: "admin", session });
  await enqueueRiderAssignment(orderId);
};

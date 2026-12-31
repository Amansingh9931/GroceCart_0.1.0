import mongoose from "mongoose";
import OrderModel from "../Models/OrderModel.js";
import InventoryModel from "../Models/InventoryModel.js";
import ProductModel from "../Models/ProductModel.js";
import StockMovementModel from "../Models/StockMovementModel.js";
import { transitionOrder } from "./orderStateService.js";

export const releaseOrderReservations = async ({ orderId, changedBy, reason, session }) => {
  const order = await OrderModel.findById(orderId).session(session);
  if (!order || order.reservationReleased) return order;

  for (const item of order.items) {
    await InventoryModel.updateOne(
      { storeId: order.storeId, productId: item.productId },
      { $inc: { reserved: -item.quantity } },
      { session }
    );
    await ProductModel.updateOne(
      { _id: item.productId },
      { $inc: { stock: item.quantity } },
      { session }
    );
    await StockMovementModel.create([{
      storeId: order.storeId,
      productId: item.productId,
      type: "release",
      quantity: item.quantity,
      orderId: order._id,
      reason,
      createdBy: changedBy,
    }], { session });
  }

  order.reservationReleased = true;
  await transitionOrder({
    orderId,
    to: "Cancelled",
    changedBy,
    reason,
    actorRole: "user",
    session,
  });
  await order.save({ session });
  return order;
};

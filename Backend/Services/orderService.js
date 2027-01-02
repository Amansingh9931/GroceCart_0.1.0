import mongoose from "mongoose";
import OrderModel from "../Models/OrderModel.js";
import InventoryModel from "../Models/InventoryModel.js";
import ProductModel from "../Models/ProductModel.js";
import StockMovementModel from "../Models/StockMovementModel.js";

export const FREE_DELIVERY_THRESHOLD = 99;
export const STANDARD_DELIVERY_FEE = 10;

export const calculateDeliveryFee = (subtotal) =>
  subtotal >= FREE_DELIVERY_THRESHOLD ? 0 : STANDARD_DELIVERY_FEE;

const CUSTOMER_CANCELLABLE_STATUSES = [
  "Placed",
  "Confirmed",
  "Picking",
  "Packed",
  "Assigned",
];

export const cancelOrderWithRestock = async ({
  orderId,
  userId,
  actorRole,
  reason,
  session,
}) => {
  const allowedStatuses = actorRole === "admin"
    ? ["Placed", "Confirmed", "Picking", "Packed", "Assigned", "Out for Delivery"]
    : CUSTOMER_CANCELLABLE_STATUSES;
  const filter = {
    _id: orderId,
    status: { $in: allowedStatuses },
    reservationReleased: { $ne: true },
  };
  if (actorRole !== "admin") filter.userId = userId;

  const order = await OrderModel.findOneAndUpdate(
    filter,
    [
      {
        $set: {
          status: "Cancelled",
          reservationReleased: true,
          cancellation: {
            reason: reason || `Cancelled by ${actorRole}`,
            cancelledAt: new Date(),
          },
          statusHistory: {
            $concatArrays: [
              { $ifNull: ["$statusHistory", []] },
              [{
                from: "$status",
                to: "Cancelled",
                changedBy: userId ? new mongoose.Types.ObjectId(String(userId)) : null,
                reason: reason || `Cancelled by ${actorRole}`,
                changedAt: new Date(),
              }],
            ],
          },
        },
      },
    ],
    { new: true, session, updatePipeline: true }
  );
  if (!order) return null;

  for (const item of order.items) {
    await InventoryModel.updateOne(
      {
        storeId: order.storeId,
        productId: item.productId,
        reserved: { $gte: item.quantity },
      },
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
      createdBy: userId,
    }], { session });
  }

  return order;
};

export const isValidObjectId = (value) => mongoose.isValidObjectId(String(value || ""));

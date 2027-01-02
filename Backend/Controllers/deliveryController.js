import orderModel from "../Models/OrderModel.js";
import userModel from "../Models/UserModel.js";
import AddressModel from "../Models/AddressModel.js";
import productModel from "../Models/ProductModel.js";
import { emitOrderStatusUpdate } from "../socketServer.js";
import mongoose from "mongoose";
import { transitionOrder } from "../Services/orderStateService.js";
import crypto from "crypto";

// GET ALL AVAILABLE ORDERS (delivery pool)
const getAvailableOrders = async (req, res) => {
  try {
    const deliveryAgentId = req.user.id;

    console.log("[Delivery] 🚀 Fetching available orders for agent:", deliveryAgentId);

    // Get delivery agent's current active order
    const activeOrder = await orderModel.findOne({
      deliveryAgentId,
      status: { $in: ["Assigned", "Out for Delivery"] },
    });

    console.log("[Delivery] Agent active order:", activeOrder?._id || "none");

    // If agent has active order, can't see available orders
    if (activeOrder) {
      return res.json({
        success: true,
        orders: [],
        activeOrder: activeOrder._id,
        message: "Complete current delivery first",
      });
    }

    // Get all pending orders with address details and product images
    const orders = await orderModel
      .find({ status: "Packed", deliveryAgentId: null })
      .populate("addressId")  // Populate address details
      .populate("userId", "name email mobile")  // Populate user name
      .sort({ date: -1 });

    console.log("[Delivery] ✅ Found pending orders:", orders.length);

    // Add product images
    const ordersWithDetails = await Promise.all(
      orders.map(async (order) => {
        const orderObj = order.toObject();

        // Use populated user data instead of querying again
        orderObj.userName = orderObj.userId?.name || "Unknown";

        // Verify address is populated
        if (!orderObj.addressId) {
          console.log("[Delivery] ⚠️ Order missing address:", order._id);
          return null;
        }

        // Get product images
        orderObj.items = await Promise.all(
          orderObj.items.map(async (item) => {
            try {
              const product = await productModel.findById(item._id || item.id);
              return {
                ...item,
                image: product?.imageUrl?.[0] || null,
                productName: product?.name || item.name,
              };
            } catch (err) {
              return item;
            }
          })
        );

        return orderObj;
      })
    );

    // Filter out null orders (missing address)
    const validOrders = ordersWithDetails.filter(o => o !== null);

    console.log("[Delivery] ✅ Returning orders with details:", validOrders.length);
    res.json({ success: true, orders: validOrders });
  } catch (err) {
    console.log("[Delivery] ❌ Error:", err.message);
    res.status(500).json({ success: false, message: err.message });
  }
};

// ACCEPT ORDER (delivery agent takes order)
const acceptOrder = async (req, res) => {
  try {
    const { orderId } = req.body;
    const deliveryAgentId = req.user.id;

    console.log("[AcceptOrder] 🔄 Agent accepting order:", { agentId: deliveryAgentId, orderId });

    // Check if agent already has active delivery
    const activeOrder = await orderModel.findOne({
      deliveryAgentId,
      status: { $in: ["Assigned", "Out for Delivery"] },
    });

    if (activeOrder) {
      console.log("[AcceptOrder] ❌ Agent already has active order:", activeOrder._id);
      return res.status(400).json({
        success: false,
        message: "Complete current delivery first",
      });
    }

    const session = await mongoose.startSession();
    let acceptedOrder;
    try {
      await session.withTransaction(async () => {
        const agent = await userModel.findById(deliveryAgentId).session(session);
        if (!agent || agent.status !== "active") throw new Error("Agent unavailable");

        const claimedAgent = await userModel.findOneAndUpdate(
          { _id: deliveryAgentId, activeOrderId: null },
          { $set: { activeOrderId: orderId } },
          { new: true, session }
        );
        if (!claimedAgent) throw new Error("AGENT_ALREADY_ACTIVE");

        const order = await orderModel.findOneAndUpdate(
          { _id: orderId, status: "Packed", deliveryAgentId: null },
          {
            $set: {
              deliveryAgentId,
              deliveryAgentName: agent.name,
              acceptedAt: new Date(),
            },
          },
          { new: true, session }
        );
        if (!order) throw new Error("ORDER_UNAVAILABLE");

        acceptedOrder = await transitionOrder({
          orderId: order._id,
          to: "Assigned",
          changedBy: deliveryAgentId,
          reason: "Delivery agent accepted",
          actorRole: "deliveryBoy",
          session,
        });
      });
    } finally {
      await session.endSession();
    }
    emitOrderStatusUpdate(acceptedOrder._id, acceptedOrder.status);

    console.log("[AcceptOrder] ✅ Order accepted successfully:", {
      orderId,
      agentName: acceptedOrder.deliveryAgentName,
    });

    res.json({
      success: true,
      message: "Order accepted successfully",
      order: acceptedOrder._id,
    });
  } catch (err) {
    if (err.message === "ORDER_UNAVAILABLE") {
      return res.status(409).json({ success: false, message: "Order is no longer available" });
    }
    if (err.message === "AGENT_ALREADY_ACTIVE") {
      return res.status(409).json({ success: false, message: "Complete current delivery first" });
    }
    console.log("[AcceptOrder] ❌ Error:", err.message);
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET ACTIVE DELIVERY FOR AGENT
const getActiveDelivery = async (req, res) => {
  try {
    const deliveryAgentId = req.user.id;

    const order = await orderModel
      .findOne({
        deliveryAgentId,
        status: { $in: ["Accepted", "Out for Delivery"] },
      })
      .populate("addressId")
      .populate("userId", "name email mobile");  // Populate user data

    if (!order) {
      return res.json({ success: true, order: null });
    }

    // ❗ Check mapDetails
    if (
      !order.addressId ||
      !order.addressId.mapDetails ||
      !order.addressId.mapDetails.latitude ||
      !order.addressId.mapDetails.longitude
    ) {
      return res.json({
        success: false,
        message: "Address location not available",
      });
    }

    const orderObj = order.toObject();

    // Use populated user data
    orderObj.user = {
      name: orderObj.userId?.name,
      email: orderObj.userId?.email,
      phone: orderObj.userId?.mobile,
    };

    // Get product details with images
    orderObj.items = await Promise.all(
      orderObj.items.map(async (item) => {
        try {
          const product = await productModel.findById(item._id || item.id);
          return {
            ...item,
            image: product?.imageUrl?.[0] || null,
            productName: product?.name || item.name,
          };
        } catch (err) {
          return item;
        }
      })
    );

    res.json({ success: true, order: orderObj });
  } catch (err) {
    console.log(err);
    res.json({ success: false, message: err.message });
  }
};

// MARK ORDER AS OUT FOR DELIVERY
const markOutForDelivery = async (req, res) => {
  try {
    const { orderId } = req.body;
    const deliveryAgentId = req.user.id;

    const order = await orderModel.findById(orderId);

    if (!order || order.deliveryAgentId?.toString() !== deliveryAgentId) {
      return res.status(403).json({ success: false, message: "Unauthorized" });
    }
    await transitionOrder({
      orderId,
      to: "Out for Delivery",
      changedBy: deliveryAgentId,
      reason: "Delivery started",
      actorRole: "deliveryBoy",
    });
    emitOrderStatusUpdate(orderId, "Out for Delivery");

    res.json({
      success: true,
      message: "Marked as out for delivery",
    });
  } catch (err) {
    console.log(err);
    res.status(500).json({ success: false, message: err.message });
  }
};

// MARK ORDER AS DELIVERED
const markDelivered = async (req, res) => {
  const session = await mongoose.startSession();
  try {
    const { orderId, otp } = req.body;
    const deliveryAgentId = req.user.id;

    let commission = 0;
    let alreadyDelivered = false;
    await session.withTransaction(async () => {
      const order = await orderModel.findOne({
        _id: orderId,
        deliveryAgentId,
        status: "Out for Delivery",
      }).session(session);

      if (!order) {
        const existing = await orderModel.findOne({
          _id: orderId,
          deliveryAgentId,
          status: "Delivered",
          commissionPaid: true,
        }).session(session);
        if (existing) {
          alreadyDelivered = true;
          commission = existing.commission;
          return;
        }
        if (!order.deliveryOtpHash || !order.deliveryOtpExpiresAt || order.deliveryOtpExpiresAt < new Date()) {
          throw new Error("OTP_REQUIRED");
        }
        const otpHash = crypto.createHash("sha256").update(String(otp || "")).digest("hex");
        if (order.otpAttempts >= 5) throw new Error("OTP_LOCKED");
        if (otpHash !== order.deliveryOtpHash) {
          await orderModel.updateOne({ _id: order._id }, { $inc: { otpAttempts: 1 } }, { session });
          throw new Error("INVALID_OTP");
        }
        throw new Error("UNAUTHORIZED_OR_INVALID");
      }

      commission = order.amount * 0.05;
      const updatedOrder = await orderModel.findOneAndUpdate(
        { _id: order._id, status: "Out for Delivery", commissionPaid: false },
        {
          $set: {
            deliveredAt: new Date(),
            commission,
            commissionPaid: true,
          },
        },
        { new: true, session }
      );
      if (!updatedOrder) throw new Error("DELIVERY_ALREADY_PROCESSED");

      await transitionOrder({
        orderId: order._id,
        to: "Delivered",
        changedBy: deliveryAgentId,
        reason: "Delivery completed",
        actorRole: "deliveryBoy",
        session,
      });

      await userModel.findByIdAndUpdate(
        deliveryAgentId,
        { $inc: { totalEarnings: commission, totalDeliveries: 1 }, $set: { activeOrderId: null } },
        { session }
      );
    });

    const order = await orderModel.findById(orderId).select("_id status").lean();
    emitOrderStatusUpdate(order._id, order.status);

    res.json({
      success: true,
      message: alreadyDelivered ? "Order was already delivered" : "Order delivered successfully",
      commission,
      alreadyDelivered,
    });
  } catch (err) {
    if (err.message === "OTP_REQUIRED") {
      return res.status(400).json({ success: false, message: "Delivery OTP is required" });
    }
    if (err.message === "INVALID_OTP") {
      return res.status(400).json({ success: false, message: "Invalid delivery OTP" });
    }
    if (err.message === "OTP_LOCKED") {
      return res.status(429).json({ success: false, message: "Too many OTP attempts" });
    }
    if (err.message === "UNAUTHORIZED_OR_INVALID") {
      return res.status(403).json({ success: false, message: "Unauthorized" });
    }
    console.log(err);
    res.status(500).json({ success: false, message: err.message });
  } finally {
    await session.endSession();
  }
};

// GET DELIVERY HISTORY
const getDeliveryHistory = async (req, res) => {
  try {
    const deliveryAgentId = req.user.id;

    const orders = await orderModel
      .find({
        deliveryAgentId,
        status: "Delivered",
      })
      .populate("addressId")
      .populate("userId", "name email mobile")
      .sort({ deliveredAt: -1 });

    // Add product images
    const ordersWithDetails = await Promise.all(
      orders.map(async (order) => {
        const orderObj = order.toObject();

        // Use populated user data
        orderObj.userName = orderObj.userId?.name || "Unknown";

        // Get product images
        orderObj.items = await Promise.all(
          orderObj.items.map(async (item) => {
            try {
              const product = await productModel.findById(item._id || item.id);
              return {
                ...item,
                image: product?.imageUrl?.[0] || null,
              };
            } catch (err) {
              return item;
            }
          })
        );

        return orderObj;
      })
    );

    res.json({ success: true, orders: ordersWithDetails });
  } catch (err) {
    console.log(err);
    res.json({ success: false, message: err.message });
  }
};

// GET DELIVERY AGENT EARNINGS
const getEarnings = async (req, res) => {
  try {
    const deliveryAgentId = req.user.id;

    const agent = await userModel.findById(deliveryAgentId).select(
      "name email totalEarnings totalDeliveries"
    );

    if (!agent) {
      return res.status(404).json({ success: false, message: "Agent not found" });
    }

    const deliveredOrders = await orderModel.countDocuments({
      deliveryAgentId,
      status: "Delivered",
    });

    res.json({
      success: true,
      earnings: {
        totalEarnings: agent.totalEarnings || 0,
        totalDeliveries: agent.totalDeliveries || 0,
        commissionRate: 5,
      },
    });
  } catch (err) {
    console.log(err);
    res.json({ success: false, message: err.message });
  }
};

// REJECT ORDER
const rejectOrder = async (req, res) => {
  try {
    const { orderId } = req.body;
    const deliveryAgentId = req.user.id;

    const order = await orderModel.findById(orderId);

    if (!order || order.deliveryAgentId?.toString() !== deliveryAgentId) {
      return res.status(403).json({ success: false, message: "Unauthorized" });
    }

    if (order.status !== "Assigned") {
      return res.status(400).json({
        success: false,
        message: "Can only reject assigned orders",
      });
    }

    await transitionOrder({
      orderId,
      to: "Packed",
      changedBy: deliveryAgentId,
      reason: "Delivery agent rejected",
      actorRole: "deliveryBoy",
    });
    await orderModel.updateOne(
      { _id: orderId },
      { $set: { deliveryAgentId: null, deliveryAgentName: null, acceptedAt: null } }
    );
    await userModel.updateOne({ _id: deliveryAgentId }, { $set: { activeOrderId: null } });
    emitOrderStatusUpdate(orderId, "Packed");

    res.json({
      success: true,
      message: "Order rejected",
    });
  } catch (err) {
    console.log(err);
    res.status(500).json({ success: false, message: err.message });
  }
};

export {
  getAvailableOrders,
  acceptOrder,
  getActiveDelivery,
  markOutForDelivery,
  markDelivered,
  getDeliveryHistory,
  getEarnings,
  rejectOrder,
};

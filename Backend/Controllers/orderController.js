import orderModel from "../Models/OrderModel.js";
import userModel from "../Models/UserModel.js";
import AddressModel from "../Models/AddressModel.js";
import productModel from "../Models/ProductModel.js";
import mongoose from "mongoose";
import StoreModel from "../Models/StoreModel.js";
import InventoryModel from "../Models/InventoryModel.js";
import StockMovementModel from "../Models/StockMovementModel.js";
import CouponModel from "../Models/CouponModel.js";
import NotificationModel from "../Models/NotificationModel.js";
import crypto from "crypto";
import Razorpay from "razorpay";
import { releaseOrderReservations } from "../Services/reservationService.js";
import { sendDeliveryOtpEmail } from "../Services/emailService.js";
import { calculateDeliveryFee, cancelOrderWithRestock } from "../Services/orderService.js";
import { cacheDelete } from "../Services/cacheService.js";
import { emitOrderStatusUpdate } from "../socketServer.js";
import { enqueueOrderEvent } from "../Services/queueService.js";

const copyAddress = (address) => ({
  firstName: address.firstName,
  lastName: address.lastName,
  email: address.email,
  phone: address.phone,
  street: address.street,
  city: address.city,
  state: address.state,
  zipcode: address.zipcode,
  country: address.country,
  mapDetails: {
    latitude: address.mapDetails?.latitude,
    longitude: address.mapDetails?.longitude,
    landmark: address.mapDetails?.landmark || "",
    instructions: address.mapDetails?.instructions || "",
  },
});

//placing order using cod method
const placeOrder = async (req, res) => {
  const session = await mongoose.startSession();
  try {
    const userId = req.user.id;
    const { items, addressId, paymentMethod = "COD", couponCode } = req.body;
    const idempotencyKey = String(req.headers?.["x-idempotency-key"] || req.body.idempotencyKey || "").trim().slice(0, 128);
    if (idempotencyKey) {
      const existing = await orderModel.findOne({ idempotencyKey, userId }).lean();
      if (existing) {
        return res.status(200).json({
          success: true,
          message: "Order already placed",
          orderId: existing._id,
          idempotent: true,
        });
      }
    }
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: "At least one item is required" });
    }

    const address = await AddressModel.findOne({ _id: addressId, userId }).lean();
    if (!address) return res.status(404).json({ success: false, message: "Address not found" });
    if (!Number.isFinite(address.mapDetails?.latitude) || !Number.isFinite(address.mapDetails?.longitude)) {
      return res.status(400).json({ success: false, message: "A map location is required for delivery" });
    }

    const requested = new Map();
    for (const item of items) {
      const productId = String(item.productId || item._id || item.id || "");
      const quantity = Number(item.quantity);
      if (!mongoose.isValidObjectId(productId) || !Number.isInteger(quantity) || quantity < 1) {
        return res.status(400).json({ success: false, message: "Invalid order item" });
      }
      requested.set(productId, (requested.get(productId) || 0) + quantity);
    }

    let createdOrder;
    await session.withTransaction(async () => {
      const store = await StoreModel.findOneAndUpdate(
        { code: "DEFAULT" },
        {
          $setOnInsert: {
            name: "Default Dark Store",
            code: "DEFAULT",
            address: "Default store",
            active: true,
          },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true, session }
      );
      const orderItems = [];
      let subtotal = 0;

      for (const [productId, quantity] of requested) {
        const product = await productModel.findById(productId).session(session);
        if (!product) throw new Error("INSUFFICIENT_STOCK");
        let inventory = await InventoryModel.findOne({ storeId: store._id, productId }).session(session);
        if (!inventory) {
          [inventory] = await InventoryModel.create([{
            storeId: store._id,
            productId,
            onHand: Math.max(0, Number(product.stock || 0)),
            reserved: 0,
            reorderLevel: 0,
            binLocation: "",
          }], { session });
        }
        const reservedInventory = await InventoryModel.findOneAndUpdate(
          { _id: inventory._id, $expr: { $gte: [{ $subtract: ["$onHand", "$reserved"] }, quantity] } },
          { $inc: { reserved: quantity } },
          { new: true, session }
        );
        if (!reservedInventory) throw new Error("INSUFFICIENT_STOCK");
        await productModel.findByIdAndUpdate(productId, { $inc: { stock: -quantity } }, { session });
        await StockMovementModel.create([{
          storeId: store._id,
          productId,
          type: "reserve",
          quantity,
          reason: "Order reservation",
          createdBy: userId,
        }], { session });

        const lineTotal = product.price * quantity;
        subtotal += lineTotal;
        orderItems.push({
          productId: product._id,
          name: product.name,
          imageUrl: product.imageUrl || [],
          quantity,
          size: product.quantity || "",
          unitPrice: product.price,
          lineTotal,
        });
      }

      let discount = 0;
      if (couponCode) {
        const coupon = await CouponModel.findOne({
          code: String(couponCode).toUpperCase(),
          active: true,
          expiresAt: { $gt: new Date() },
          usedBy: { $ne: userId },
          minSubtotal: { $lte: subtotal },
        }).session(session);
        if (!coupon) throw new Error("INVALID_COUPON");
        discount = coupon.type === "fixed"
          ? Math.min(coupon.value, subtotal)
          : subtotal * coupon.value / 100;
        if (coupon.maxDiscount) discount = Math.min(discount, coupon.maxDiscount);
        await CouponModel.updateOne({ _id: coupon._id }, { $addToSet: { usedBy: userId } }, { session });
      }
      const deliveryFee = calculateDeliveryFee(subtotal);
      const [order] = await orderModel.create([{
        userId,
        storeId: store._id,
        items: orderItems,
        amount: Math.max(0, subtotal - discount) + deliveryFee,
        subtotal,
        deliveryFee,
        discount,
        couponCode: couponCode ? String(couponCode).toUpperCase() : null,
        addressId,
        deliveryAddress: copyAddress(address),
        status: "Placed",
        idempotencyKey: idempotencyKey || null,
        statusHistory: [{ from: null, to: "Placed", changedBy: userId, reason: "Order placed", changedAt: new Date() }],
        paymentMethod,
        payment: paymentMethod === "COD" ? false : false,
        paymentStatus: "Pending",
        paymentProvider: paymentMethod === "COD" ? "COD" : "Razorpay",
        date: new Date(),
      }], { session });
      const otp = String(crypto.randomInt(100000, 1000000));
      order.deliveryOtpHash = crypto.createHash("sha256").update(otp).digest("hex");
      order.deliveryOtpExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
      await order.save({ session });
      await sendDeliveryOtpEmail({ to: address.email, otp });
      await NotificationModel.create([{
        userId,
        type: "order",
        title: "Order placed",
        message: "Your order has been placed and is being processed.",
        orderId: order._id,
      }], { session });

      await userModel.findByIdAndUpdate(userId, { cartData: {} }, { session });
      createdOrder = order;
    });

    res.status(201).json({ success: true, message: "Order placed", orderId: createdOrder._id });
    await enqueueOrderEvent("order.created", createdOrder._id);
  } catch (err) {
    if (err?.code === 11000) {
      const idempotencyKey = String(req.headers?.["x-idempotency-key"] || req.body.idempotencyKey || "").trim();
      if (idempotencyKey) {
        const existing = await orderModel.findOne({ idempotencyKey, userId: req.user.id }).lean();
        if (existing) {
          return res.status(200).json({
            success: true,
            message: "Order already placed",
            orderId: existing._id,
            idempotent: true,
          });
        }
      }
    }
    const insufficient = err.message === "INSUFFICIENT_STOCK";
    res.status(insufficient ? 409 : 500).json({
      success: false,
      message: insufficient ? "One or more items are out of stock" : err.message,
    });
  } finally {
    await session.endSession();
  }
};

const getRazorpay = () => {
  if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
    throw new Error("Razorpay is not configured");
  }
  return new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET,
  });
};

export const createRazorpayOrder = async (req, res) => {
  try {
    const order = await orderModel.findOne({ _id: req.params.orderId, userId: req.user.id });
    if (!order) return res.status(404).json({ success: false, message: "Order not found" });
    if (order.paymentStatus !== "Pending") return res.status(409).json({ success: false, message: "Payment already processed" });
    const gatewayOrder = await getRazorpay().orders.create({
      amount: Math.round(order.amount * 100),
      currency: "INR",
      receipt: order._id.toString(),
    });
    order.gatewayOrderId = gatewayOrder.id;
    await order.save();
    res.json({ success: true, gatewayOrderId: gatewayOrder.id, keyId: process.env.RAZORPAY_KEY_ID, amount: gatewayOrder.amount });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const verifyRazorpayPayment = async (req, res) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
    const expected = crypto.createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");
    if (expected !== razorpay_signature) return res.status(400).json({ success: false, message: "Invalid payment signature" });

    const order = await orderModel.findOneAndUpdate(
      { gatewayOrderId: razorpay_order_id, paymentStatus: "Pending" },
      {
        $set: {
          gatewayPaymentId: razorpay_payment_id,
          gatewaySignature: razorpay_signature,
          paymentStatus: "Paid",
          payment: true,
        },
      },
      { new: true }
    );
    if (!order) return res.status(409).json({ success: false, message: "Payment already processed" });
    res.json({ success: true, orderId: order._id });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const razorpayWebhook = async (req, res) => {
  const signature = req.headers["x-razorpay-signature"];
  const rawBody = req.rawBody;
  const expected = crypto.createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
    .update(rawBody)
    .digest("hex");
  if (signature !== expected) return res.status(400).json({ success: false, message: "Invalid webhook signature" });

  const event = JSON.parse(rawBody.toString());
  const eventId = event.payload?.payment?.entity?.id || event.event;
  const orderId = event.payload?.payment?.entity?.notes?.orderId;
  if (!orderId) return res.status(200).json({ success: true });
  const order = await orderModel.findById(orderId);
  if (!order || order.webhookEventIds.includes(eventId)) return res.status(200).json({ success: true });
  order.webhookEventIds.push(eventId);
  if (event.event === "payment.failed") {
    order.paymentStatus = "Failed";
    order.cancellation = {
      reason: "Payment failed",
      cancelledAt: new Date(),
    };
  }
  if (event.event === "payment.captured") {
    order.paymentStatus = "Paid";
    order.payment = true;
  }
  await order.save();
  if (event.event === "payment.failed" && order.status !== "Cancelled") {
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        await releaseOrderReservations({
          orderId: order._id,
          changedBy: null,
          reason: "Payment failed",
          session,
        });
      });
    } finally {
      await session.endSession();
    }
  }
  res.status(200).json({ success: true });
};

export const cancelOrder = async (req, res) => {
  const session = await mongoose.startSession();
  try {
    let cancelledOrder;
    await session.withTransaction(async () => {
      cancelledOrder = await cancelOrderWithRestock({
        orderId: req.params.orderId,
        userId: req.user.id,
        actorRole: "user",
        reason: req.body.reason || "Cancelled by customer",
        session,
      });
    });
    if (!cancelledOrder) throw new Error("ORDER_NOT_CANCELLABLE");
    await cacheDelete("catalogue:mongodb-products:v1");
    emitOrderStatusUpdate(cancelledOrder._id, "Cancelled");
    res.json({ success: true, message: "Order cancelled", order: cancelledOrder });
  } catch (error) {
    const code = error.message === "ORDER_NOT_CANCELLABLE" ? 409 : 500;
    res.status(code).json({ success: false, message: code === 500 ? "Unable to cancel order" : "Order cannot be cancelled" });
  } finally {
    await session.endSession();
  }
};

export const refundOrder = async (req, res) => {
  try {
    const order = await orderModel.findById(req.params.orderId);
    if (!order || order.paymentStatus !== "Paid" || order.refund?.refundId) {
      return res.status(409).json({ success: false, message: "Order is not refundable" });
    }
    const amount = Math.round((req.body.amount || order.amount) * 100);
    const refund = await getRazorpay().payments.refund(order.gatewayPaymentId, { amount });
    order.refund = {
      refundId: refund.id,
      amount: refund.amount / 100,
      status: refund.status,
    };
    order.paymentStatus = refund.status === "processed" ? "Refunded" : "Partially Refunded";
    await order.save();
    res.json({ success: true, refund: order.refund });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

//placing order using stripe
const placeOrderStripe = async (req, res) => {};

//placing orders using razorpay method
const placeOrderRazorpay = async (req, res) => {};

// all order data for admin (most recent first)
const allOrders = async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const [orders, total] = await Promise.all([
      orderModel.find({})
      .sort({ date: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate("addressId"),
      orderModel.countDocuments({}),
    ]);
    
    // Fetch product images for each item in orders
    const ordersWithImages = await Promise.all(
      orders.map(async (order) => {
        const orderObj = order.toObject();
        
        // Include address data explicitly
        if (order.addressId) {
          orderObj.address = order.addressId;
        }
        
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

    res.json({
      success: true,
      orders: ordersWithImages,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (err) {
    console.log(err);
    res.json({ success: false, message: err.message });
  }
};

// order data for frontend (most recent first)
const userOrders = async (req, res) => {
  try {
    const userId = req.user.id;
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const [orders, total] = await Promise.all([
      orderModel.find({ userId })
      .sort({ date: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate("addressId"),
      orderModel.countDocuments({ userId }),
    ]);

    // Fetch product images for each item in orders
    const ordersWithImages = await Promise.all(
      orders.map(async (order) => {
        const orderObj = order.toObject();
        
        // Include address data explicitly
        if (order.addressId) {
          orderObj.address = order.addressId;
        }
        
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

    res.json({
      success: true,
      orders: ordersWithImages,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (err) {
    console.log(err);
    res.json({ success: false, message: err.message });
  }
};

//update order status from admin
const updateStatus = async (req, res) => {
  try {
    const { orderId, status } = req.body;
    if (status === "Cancelled") {
      const session = await mongoose.startSession();
      try {
        let cancelledOrder;
        await session.withTransaction(async () => {
          cancelledOrder = await cancelOrderWithRestock({
            orderId,
            userId: req.user.id,
            actorRole: "admin",
            reason: "Cancelled by admin",
            session,
          });
        });
        if (!cancelledOrder) throw new Error("Order cannot be cancelled");
        await cacheDelete("catalogue:mongodb-products:v1");
        emitOrderStatusUpdate(cancelledOrder._id, "Cancelled");
        return res.json({ success: true, message: "Status updated", order: cancelledOrder });
      } finally {
        await session.endSession();
      }
    }
    const order = await transitionOrder({
      orderId,
      to: status,
      changedBy: req.user.id,
      reason: "Admin status update",
      actorRole: "admin",
    });
    emitOrderStatusUpdate(order._id, order.status);
    res.json({ success: true, message: "Status updated", order });
  } catch (err) {
    console.log(err);
    res.json({ success: false, message: err.message });
  }
};

export {
  placeOrder,
  placeOrderRazorpay,
  placeOrderStripe,
  allOrders,
  userOrders,
  updateStatus,
};

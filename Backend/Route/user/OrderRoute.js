import express from "express";
import Auth from "../../Middleware/Auth.js";
import {
  placeOrder,
  userOrders,
  createRazorpayOrder,
  verifyRazorpayPayment,
  razorpayWebhook,
  cancelOrder,
  refundOrder,
} from "../../Controllers/orderController.js";
import adminAuth from "../../Middleware/adminAuth.js";
import NotificationModel from "../../Models/NotificationModel.js";
import RatingModel from "../../Models/RatingModel.js";

const router = express.Router();

router.post("/place", Auth, placeOrder);
router.get("/me", Auth, userOrders);
router.post("/:orderId/razorpay", Auth, createRazorpayOrder);
router.post("/razorpay/verify", Auth, verifyRazorpayPayment);
router.post("/razorpay/webhook", razorpayWebhook);
router.post("/:orderId/cancel", Auth, cancelOrder);
router.post("/:orderId/refund", adminAuth, refundOrder);
router.post("/:orderId/reorder", Auth, async (req, res) => {
  const order = await (await import("../../Models/OrderModel.js")).default.findOne({
    _id: req.params.orderId,
    userId: req.user.id,
  });
  if (!order) return res.status(404).json({ message: "Order not found" });
  res.json({
    success: true,
    items: order.items.map((item) => ({ productId: item.productId, quantity: item.quantity })),
  });
});
router.post("/:orderId/rating", Auth, async (req, res) => {
  const order = await (await import("../../Models/OrderModel.js")).default.findOne({
    _id: req.params.orderId,
    userId: req.user.id,
    status: "Delivered",
  });
  if (!order) return res.status(404).json({ message: "Delivered order not found" });
  const rating = Number(req.body.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ message: "Rating must be between 1 and 5" });
  }
  const created = await RatingModel.findOneAndUpdate(
    { orderId: order._id },
    { $setOnInsert: { orderId: order._id, userId: req.user.id, rating, review: String(req.body.review || "").slice(0, 1000) } },
    { upsert: true, new: true }
  );
  res.status(201).json({ success: true, rating: created });
});
router.get("/notifications", Auth, async (req, res) => {
  const notifications = await NotificationModel.find({ userId: req.user.id }).sort({ createdAt: -1 }).limit(50);
  res.json({ success: true, notifications });
});

export default router;

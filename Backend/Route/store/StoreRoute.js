import express from "express";
import adminAuth from "../../Middleware/adminAuth.js";
import { storeAuth } from "../../Middleware/storeAuth.js";
import {
  getStoreDashboard,
  receiveStock,
  setShift,
  assignOrder,
  packOrder,
  reportMissingItems,
  createStoreStaff,
} from "../../Controllers/darkStoreController.js";

const router = express.Router();

router.post("/staff", adminAuth, createStoreStaff);
router.get("/dashboard", storeAuth(["storeManager", "darkStoreManager", "picker", "darkStoreEmployee"]), getStoreDashboard);
router.post("/stock/receive", storeAuth(["storeManager", "darkStoreManager"]), receiveStock);
router.post("/shift", storeAuth(["picker", "darkStoreEmployee"]), setShift);
router.post("/orders/:orderId/assign", storeAuth(["storeManager", "darkStoreManager"]), assignOrder);
router.post("/orders/:orderId/pack", storeAuth(["picker", "darkStoreEmployee"]), packOrder);
router.post("/orders/:orderId/missing", storeAuth(["picker", "darkStoreEmployee"]), reportMissingItems);
router.post("/orders/:orderId/missing/:productId/resolve", storeAuth(["storeManager", "darkStoreManager"]), async (req, res) => {
  const order = await (await import("../../Models/OrderModel.js")).default.findOne({
    _id: req.params.orderId,
    storeId: req.user.storeId,
  });
  if (!order) return res.status(404).json({ message: "Order not found" });
  const resolution = req.body.resolution;
  if (!["substitute", "refund"].includes(resolution)) {
    return res.status(400).json({ message: "Invalid resolution" });
  }
  const item = order.missingItems.find((entry) => String(entry.productId) === req.params.productId);
  if (!item) return res.status(404).json({ message: "Missing item not found" });
  item.resolution = resolution;
  item.resolvedAt = new Date();
  await order.save();
  res.json({ success: true, order });
});

export default router;

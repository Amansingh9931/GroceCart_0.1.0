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
router.get("/dashboard", storeAuth(["storeManager"]), getStoreDashboard);
router.post("/stock/receive", storeAuth(["storeManager"]), receiveStock);
router.post("/shift", storeAuth(["picker"]), setShift);
router.post("/orders/:orderId/assign", storeAuth(["storeManager"]), assignOrder);
router.post("/orders/:orderId/pack", storeAuth(["picker"]), packOrder);
router.post("/orders/:orderId/missing", storeAuth(["picker"]), reportMissingItems);

export default router;

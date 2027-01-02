import mongoose from "mongoose";

const stockMovementSchema = new mongoose.Schema({
  storeId: { type: mongoose.Schema.Types.ObjectId, ref: "store", required: true, index: true },
  productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true, index: true },
  batchId: { type: mongoose.Schema.Types.ObjectId, ref: "batch", default: null },
  type: {
    type: String,
    enum: ["receive", "adjust", "reserve", "release", "packing-deduct"],
    required: true,
  },
  quantity: { type: Number, required: true },
  reason: { type: String, default: "" },
  orderId: { type: mongoose.Schema.Types.ObjectId, ref: "order", default: null },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "user", default: null },
}, { timestamps: true });

export default mongoose.models.stockMovement ||
  mongoose.model("stockMovement", stockMovementSchema);

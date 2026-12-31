import mongoose from "mongoose";

const batchSchema = new mongoose.Schema({
  storeId: { type: mongoose.Schema.Types.ObjectId, ref: "store", required: true, index: true },
  productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true, index: true },
  batchNumber: { type: String, required: true, trim: true },
  expiryDate: { type: Date, default: null },
  quantity: { type: Number, required: true, min: 0 },
  receivedAt: { type: Date, default: () => new Date() },
}, { timestamps: true });

batchSchema.index({ storeId: 1, productId: 1, expiryDate: 1 });

export default mongoose.models.batch || mongoose.model("batch", batchSchema);

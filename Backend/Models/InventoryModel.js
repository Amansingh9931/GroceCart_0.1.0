import mongoose from "mongoose";

const inventorySchema = new mongoose.Schema({
  storeId: { type: mongoose.Schema.Types.ObjectId, ref: "store", required: true, index: true },
  productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true, index: true },
  onHand: { type: Number, required: true, min: 0, default: 0 },
  reserved: { type: Number, required: true, min: 0, default: 0 },
  reorderLevel: { type: Number, required: true, min: 0, default: 0 },
  binLocation: { type: String, trim: true, default: "" },
}, { timestamps: true });

inventorySchema.index({ storeId: 1, productId: 1 }, { unique: true });

export default mongoose.models.inventory || mongoose.model("inventory", inventorySchema);

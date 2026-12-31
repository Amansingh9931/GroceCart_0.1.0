import mongoose from "mongoose";
import connectDB from "../Config/db.js";
import StoreModel from "../Models/StoreModel.js";
import ProductModel from "../Models/ProductModel.js";
import InventoryModel from "../Models/InventoryModel.js";
import BatchModel from "../Models/BatchModel.js";

await connectDB();
const store = await StoreModel.findOneAndUpdate(
  { code: "DEFAULT" },
  { $setOnInsert: { name: "Default Dark Store", code: "DEFAULT", address: "Default store", active: true } },
  { upsert: true, new: true }
);

const products = await ProductModel.find({}).select("_id stock").lean();
for (const product of products) {
  await InventoryModel.updateOne(
    { storeId: store._id, productId: product._id },
    { $setOnInsert: { onHand: product.stock || 0, reserved: 0, reorderLevel: 0, binLocation: "" } },
    { upsert: true }
  );
  const inventory = await InventoryModel.findOne({ storeId: store._id, productId: product._id });
  const batchCount = await BatchModel.countDocuments({ storeId: store._id, productId: product._id });
  if (inventory.onHand > 0 && batchCount === 0) {
    await BatchModel.create({
      storeId: store._id,
      productId: product._id,
      batchNumber: "MIGRATED",
      expiryDate: null,
      quantity: inventory.onHand,
    });
  }
}

console.log(`Dark store migration complete for ${products.length} products`);
await mongoose.disconnect();

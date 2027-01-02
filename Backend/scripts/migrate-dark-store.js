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
const existingInventoryCount = await InventoryModel.countDocuments({ storeId: store._id });
const inventoryOperations = products.map((product) => ({
  updateOne: {
    filter: { storeId: store._id, productId: product._id },
    update: {
      $setOnInsert: {
        onHand: product.stock || 0,
        reserved: 0,
        reorderLevel: 0,
        binLocation: "",
      },
    },
    upsert: true,
  },
}));

for (let index = 0; index < inventoryOperations.length; index += 500) {
  await InventoryModel.bulkWrite(inventoryOperations.slice(index, index + 500), { ordered: false });
  console.log(`Inventory migration progress: ${Math.min(index + 500, products.length)} / ${products.length}`);
}

const inventories = await InventoryModel.find({ storeId: store._id, onHand: { $gt: 0 } })
  .select("_id productId onHand")
  .lean();
const existingBatchPairs = await BatchModel.find({ storeId: store._id })
  .select("productId")
  .lean();
const coveredProducts = new Set(existingBatchPairs.map((batch) => String(batch.productId)));
const batchDocuments = inventories
  .filter((inventory) => !coveredProducts.has(String(inventory.productId)))
  .map((inventory) => ({
    storeId: store._id,
    productId: inventory.productId,
    batchNumber: "MIGRATED",
    expiryDate: null,
    quantity: inventory.onHand,
  }));

for (let index = 0; index < batchDocuments.length; index += 500) {
  await BatchModel.insertMany(batchDocuments.slice(index, index + 500), { ordered: false });
  console.log(`Batch migration progress: ${Math.min(index + 500, batchDocuments.length)} / ${batchDocuments.length}`);
}

console.log(`Dark store migration complete for ${products.length} products (${existingInventoryCount} inventory records existed before migration)`);
await mongoose.disconnect();

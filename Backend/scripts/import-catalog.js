import mongoose from "mongoose";
import connectDB from "../Config/db.js";
import productModel from "../Models/ProductModel.js";
import { getCatalogProducts } from "../Services/catalogService.js";

const importCatalog = async () => {
  await connectDB();

  const catalogProducts = await getCatalogProducts();
  if (catalogProducts.length === 0) {
    throw new Error("No catalogue products found");
  }

  const operations = catalogProducts.map((product) => {
    const { _id, price, stock, ...fields } = product;

    return {
      updateOne: {
        filter: { catalogId: _id },
        update: {
          $set: fields,
          $setOnInsert: {
            catalogId: _id,
            price,
            stock,
          },
        },
        upsert: true,
      },
    };
  });

  const result = await productModel.bulkWrite(operations, {
    ordered: false,
  });

  console.log(
    `Catalogue import complete: ${result.upsertedCount} added, ${result.modifiedCount} updated`
  );
};

try {
  await importCatalog();
} catch (error) {
  console.error("Catalogue import failed:", error);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}

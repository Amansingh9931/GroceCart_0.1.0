import mongoose from "mongoose";

const productSchema = new mongoose.Schema(
  {
    catalogId: {
      type: String,
      unique: true,
      sparse: true,
    },

    name: {
      type: String,
      required: true,
    },

    description: {
      type: String,
      required: true,
    },

    price: {
      type: Number,
      required: true,
    },

    imageUrl: {
      type: [String],
      required: true,
    },

    category: {
      type: String,
    },

    subCategory: {
      type: String,
    },

    quantity: {
      type: String,
    },

    originalPrice: {
      type: Number,
    },

    source: {
      type: String,
    },

    stock: {
      type: Number,
      required: true,
      default: 0,
    },
    searchKeywords: {
      type: [String],
      default: [],
      index: true,
    },
  },
  { timestamps: true }
);

const productModel =
  mongoose.models.Product || mongoose.model("Product", productSchema);

productSchema.index({ category: 1, stock: 1, price: 1 });
productSchema.index({ name: "text", description: "text" });

export default productModel;

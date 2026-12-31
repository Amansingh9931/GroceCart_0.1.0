import mongoose from "mongoose";

const ratingSchema = new mongoose.Schema({
  orderId: { type: mongoose.Schema.Types.ObjectId, ref: "order", required: true, unique: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true },
  productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product", default: null },
  rating: { type: Number, required: true, min: 1, max: 5 },
  review: { type: String, trim: true, maxlength: 1000, default: "" },
}, { timestamps: true });

export default mongoose.models.rating || mongoose.model("rating", ratingSchema);

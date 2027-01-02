import mongoose from "mongoose";

const couponSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true, uppercase: true, trim: true },
  type: { type: String, enum: ["fixed", "percent"], required: true },
  value: { type: Number, required: true, min: 0 },
  minSubtotal: { type: Number, default: 0 },
  maxDiscount: { type: Number, default: null },
  expiresAt: { type: Date, required: true },
  active: { type: Boolean, default: true },
  usedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: "user" }],
}, { timestamps: true });

export default mongoose.models.coupon || mongoose.model("coupon", couponSchema);

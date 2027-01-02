import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true, index: true },
  type: { type: String, required: true },
  title: { type: String, required: true },
  message: { type: String, required: true },
  orderId: { type: mongoose.Schema.Types.ObjectId, ref: "order", default: null },
  readAt: { type: Date, default: null },
}, { timestamps: true });

export default mongoose.models.notification || mongoose.model("notification", notificationSchema);

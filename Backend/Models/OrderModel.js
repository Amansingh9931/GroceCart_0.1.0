import mongoose from "mongoose";

const orderStatusHistorySchema = new mongoose.Schema({
  from: { type: String, default: null },
  to: { type: String, required: true },
  changedBy: { type: mongoose.Schema.Types.ObjectId, ref: "user", default: null },
  reason: { type: String, default: "" },
  changedAt: { type: Date, default: () => new Date() },
}, { _id: false });

const copiedAddressSchema = new mongoose.Schema({
  firstName: { type: String, required: true },
  lastName: { type: String, required: true },
  email: { type: String, required: true },
  phone: { type: String, required: true },
  street: { type: String, required: true },
  city: { type: String, required: true },
  state: { type: String, required: true },
  zipcode: { type: String, required: true },
  country: { type: String, required: true },
  mapDetails: {
    latitude: { type: Number, required: true },
    longitude: { type: Number, required: true },
    landmark: { type: String, default: "" },
    instructions: { type: String, default: "" },
  },
}, { _id: false });

const orderSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,  // ← FIXED: Use ObjectId reference instead of String
    ref: "user",
    required: true,
  },
  items: [{
    productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
    name: { type: String, required: true },
    imageUrl: { type: [String], default: [] },
    quantity: { type: Number, required: true, min: 1 },
    size: { type: String, default: "" },
    unitPrice: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },
  }],
  amount: {
    type: Number,
    required: true,
  },
  subtotal: {
    type: Number,
    required: true,
  },
  deliveryFee: {
    type: Number,
    required: true,
    default: 0,
  },
  addressId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "address",
    required: true,
  },
  deliveryAddress: {
    type: copiedAddressSchema,
    required: true,
  },
  status: {
    type: String,
    required: true,
    default: "Placed",
    enum: ["Placed", "Confirmed", "Picking", "Packed", "Assigned", "Out for Delivery", "Delivered", "Cancelled"],
  },
  statusHistory: {
    type: [orderStatusHistorySchema],
    default: [],
  },
  paymentMethod: {
    type: String,
    required: true,
  },
  payment: {
    type: Boolean,
    required: true,
    default: false,
  },
  deliveryAgentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "user",
    default: null,
  },
  deliveryAgentName: {
    type: String,
    default: null,
  },
  acceptedAt: {
    type: Date,
    default: null,
  },
  deliveredAt: {
    type: Date,
    default: null,
  },
  commission: {
    type: Number,
    default: 0,
  },
  commissionPaid: {
    type: Boolean,
    default: false,
  },
  paymentProvider: { type: String, default: "COD" },
  paymentStatus: {
    type: String,
    enum: ["Pending", "Paid", "Failed", "Refunded", "Partially Refunded"],
    default: "Pending",
  },
  gatewayOrderId: { type: String, default: null, index: true },
  gatewayPaymentId: { type: String, default: null, index: true },
  gatewaySignature: { type: String, default: null },
  webhookEventIds: { type: [String], default: [] },
  refund: {
    refundId: { type: String, default: null },
    amount: { type: Number, default: 0 },
    status: { type: String, default: null },
  },
  cancellation: {
    reason: { type: String, default: "" },
    cancelledAt: { type: Date, default: null },
  },
  deliveryOtpHash: { type: String, default: null },
  deliveryOtpExpiresAt: { type: Date, default: null },
  otpAttempts: { type: Number, default: 0 },
  couponCode: { type: String, default: null },
  discount: { type: Number, default: 0 },
  date: {
    type: Date,
    required: true,
  },
  storeId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "store",
    default: null,
  },
  idempotencyKey: {
    type: String,
    default: null,
  },
  pickerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "user",
    default: null,
  },
  missingItems: [{
    productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product" },
    quantity: { type: Number, min: 1 },
    reason: { type: String, default: "" },
    resolution: { type: String, enum: ["pending", "substitute", "refund"], default: "pending" },
    resolvedAt: { type: Date, default: null },
  }],
  packingStartedAt: { type: Date, default: null },
  packedAt: { type: Date, default: null },
  reservationReleased: { type: Boolean, default: false },
}, { timestamps: true });

orderSchema.index(
  { idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } } }
);
orderSchema.index({ userId: 1, date: -1 });
orderSchema.index({ status: 1, deliveryAgentId: 1, date: -1 });
orderSchema.index({ storeId: 1, status: 1, createdAt: 1 });
orderSchema.index({ date: -1 });

const OrderModel =
  mongoose.models.order || mongoose.model("order", orderSchema);
export default OrderModel;

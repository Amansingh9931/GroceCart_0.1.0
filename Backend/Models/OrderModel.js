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
  date: {
    type: Date,
    required: true,
  },
  storeId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "store",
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
  }],
  packingStartedAt: { type: Date, default: null },
  packedAt: { type: Date, default: null },
}, { timestamps: true });

const OrderModel =
  mongoose.models.order || mongoose.model("order", orderSchema);
export default OrderModel;

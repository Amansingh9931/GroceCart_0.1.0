import mongoose from "mongoose";

const storeSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  code: { type: String, required: true, unique: true, trim: true },
  address: { type: String, required: true, trim: true },
  active: { type: Boolean, default: true },
}, { timestamps: true });

export default mongoose.models.store || mongoose.model("store", storeSchema);

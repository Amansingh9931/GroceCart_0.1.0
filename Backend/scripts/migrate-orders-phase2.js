import mongoose from "mongoose";
import connectDB from "../Config/db.js";
import OrderModel from "../Models/OrderModel.js";
import AddressModel from "../Models/AddressModel.js";

const statusMap = {
  Pending: "Placed",
  Accepted: "Assigned",
  "Out for Delivery": "Out for Delivery",
  Delivered: "Delivered",
  Cancelled: "Cancelled",
};

await connectDB();

const orders = await OrderModel.find({
  $or: [
    { deliveryAddress: { $exists: false } },
    { statusHistory: { $exists: false } },
  ],
});

let migrated = 0;
for (const order of orders) {
  const address = await AddressModel.findById(order.addressId).lean();
  const mappedStatus = statusMap[order.status] || "Placed";
  const changes = {};

  if (!order.deliveryAddress && address) {
    changes.deliveryAddress = {
      firstName: address.firstName,
      lastName: address.lastName,
      email: address.email,
      phone: address.phone,
      street: address.street,
      city: address.city,
      state: address.state,
      zipcode: address.zipcode,
      country: address.country,
      mapDetails: {
        latitude: address.mapDetails?.latitude,
        longitude: address.mapDetails?.longitude,
        landmark: address.mapDetails?.landmark || "",
        instructions: address.mapDetails?.instructions || "",
      },
    };
  }

  if (!order.statusHistory?.length) {
    changes.statusHistory = [{
      from: null,
      to: mappedStatus,
      changedBy: null,
      reason: "Migrated from legacy order",
      changedAt: order.updatedAt || order.createdAt || new Date(),
    }];
  }

  if (mappedStatus !== order.status) changes.status = mappedStatus;
  if (Object.keys(changes).length > 0) {
    await OrderModel.updateOne({ _id: order._id }, { $set: changes });
    migrated += 1;
  }
}

console.log(`Phase 2 order migration complete: ${migrated} orders migrated`);
await mongoose.disconnect();

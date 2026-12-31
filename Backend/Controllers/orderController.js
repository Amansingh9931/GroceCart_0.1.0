import orderModel from "../Models/OrderModel.js";
import userModel from "../Models/UserModel.js";
import AddressModel from "../Models/AddressModel.js";
import productModel from "../Models/ProductModel.js";
import mongoose from "mongoose";
import StoreModel from "../Models/StoreModel.js";
import InventoryModel from "../Models/InventoryModel.js";
import StockMovementModel from "../Models/StockMovementModel.js";

const copyAddress = (address) => ({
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
});

//placing order using cod method
const placeOrder = async (req, res) => {
  const session = await mongoose.startSession();
  try {
    const userId = req.user.id;
    const { items, addressId, paymentMethod = "COD" } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: "At least one item is required" });
    }

    const address = await AddressModel.findOne({ _id: addressId, userId }).lean();
    if (!address) return res.status(404).json({ success: false, message: "Address not found" });
    if (!Number.isFinite(address.mapDetails?.latitude) || !Number.isFinite(address.mapDetails?.longitude)) {
      return res.status(400).json({ success: false, message: "A map location is required for delivery" });
    }

    const requested = new Map();
    for (const item of items) {
      const productId = String(item.productId || item._id || item.id || "");
      const quantity = Number(item.quantity);
      if (!mongoose.isValidObjectId(productId) || !Number.isInteger(quantity) || quantity < 1) {
        return res.status(400).json({ success: false, message: "Invalid order item" });
      }
      requested.set(productId, (requested.get(productId) || 0) + quantity);
    }

    let createdOrder;
    await session.withTransaction(async () => {
      const store = await StoreModel.findOne({ active: true }).sort({ createdAt: 1 }).session(session);
      if (!store) throw new Error("NO_ACTIVE_STORE");
      const orderItems = [];
      let subtotal = 0;

      for (const [productId, quantity] of requested) {
        const product = await productModel.findById(productId).session(session);
        if (!product) throw new Error("INSUFFICIENT_STOCK");
        const inventory = await InventoryModel.findOneAndUpdate(
          { storeId: store._id, productId, $expr: { $gte: [{ $subtract: ["$onHand", "$reserved"] }, quantity] } },
          { $inc: { reserved: quantity } },
          { new: true, session }
        );
        if (!inventory) throw new Error("INSUFFICIENT_STOCK");
        await productModel.findByIdAndUpdate(productId, { $inc: { stock: -quantity } }, { session });
        await StockMovementModel.create([{
          storeId: store._id,
          productId,
          type: "reserve",
          quantity,
          reason: "Order reservation",
          createdBy: userId,
        }], { session });

        const lineTotal = product.price * quantity;
        subtotal += lineTotal;
        orderItems.push({
          productId: product._id,
          name: product.name,
          imageUrl: product.imageUrl || [],
          quantity,
          size: product.quantity || "",
          unitPrice: product.price,
          lineTotal,
        });
      }

      const deliveryFee = subtotal >= 99 ? 0 : 10;
      const [order] = await orderModel.create([{
        userId,
        storeId: store._id,
        items: orderItems,
        amount: subtotal + deliveryFee,
        subtotal,
        deliveryFee,
        addressId,
        deliveryAddress: copyAddress(address),
        status: "Placed",
        statusHistory: [{ from: null, to: "Placed", changedBy: userId, reason: "Order placed", changedAt: new Date() }],
        paymentMethod,
        payment: false,
        date: new Date(),
      }], { session });

      await userModel.findByIdAndUpdate(userId, { cartData: {} }, { session });
      createdOrder = order;
    });

    res.status(201).json({ success: true, message: "Order placed", orderId: createdOrder._id });
  } catch (err) {
    const insufficient = err.message === "INSUFFICIENT_STOCK";
    res.status(insufficient ? 409 : 500).json({
      success: false,
      message: insufficient ? "One or more items are out of stock" : err.message,
    });
  } finally {
    await session.endSession();
  }
};

//placing order using stripe
const placeOrderStripe = async (req, res) => {};

//placing orders using razorpay method
const placeOrderRazorpay = async (req, res) => {};

// all order data for admin (most recent first)
const allOrders = async (req, res) => {
  try {
    const orders = await orderModel
      .find({})
      .sort({ date: -1, createdAt: -1 })
      .populate("addressId");
    
    // Fetch product images for each item in orders
    const ordersWithImages = await Promise.all(
      orders.map(async (order) => {
        const orderObj = order.toObject();
        
        // Include address data explicitly
        if (order.addressId) {
          orderObj.address = order.addressId;
        }
        
        orderObj.items = await Promise.all(
          orderObj.items.map(async (item) => {
            try {
              const product = await productModel.findById(item._id || item.id);
              return {
                ...item,
                image: product?.imageUrl?.[0] || null,
              };
            } catch (err) {
              return item;
            }
          })
        );
        return orderObj;
      })
    );

    res.json({ success: true, orders: ordersWithImages });
  } catch (err) {
    console.log(err);
    res.json({ success: false, message: err.message });
  }
};

// order data for frontend (most recent first)
const userOrders = async (req, res) => {
  try {
    const userId = req.user.id;
    const orders = await orderModel
      .find({ userId })
      .sort({ date: -1, createdAt: -1 })
      .populate("addressId");

    // Fetch product images for each item in orders
    const ordersWithImages = await Promise.all(
      orders.map(async (order) => {
        const orderObj = order.toObject();
        
        // Include address data explicitly
        if (order.addressId) {
          orderObj.address = order.addressId;
        }
        
        orderObj.items = await Promise.all(
          orderObj.items.map(async (item) => {
            try {
              const product = await productModel.findById(item._id || item.id);
              return {
                ...item,
                image: product?.imageUrl?.[0] || null,
              };
            } catch (err) {
              return item;
            }
          })
        );
        return orderObj;
      })
    );

    res.json({ success: true, orders: ordersWithImages });
  } catch (err) {
    console.log(err);
    res.json({ success: false, message: err.message });
  }
};

//update order status from admin
const updateStatus = async (req, res) => {
  try {
    const { orderId, status } = req.body;
    const order = await transitionOrder({
      orderId,
      to: status,
      changedBy: req.user.id,
      reason: "Admin status update",
      actorRole: "admin",
    });
    res.json({ success: true, message: "Status updated", order });
  } catch (err) {
    console.log(err);
    res.json({ success: false, message: err.message });
  }
};

export {
  placeOrder,
  placeOrderRazorpay,
  placeOrderStripe,
  allOrders,
  userOrders,
  updateStatus,
};

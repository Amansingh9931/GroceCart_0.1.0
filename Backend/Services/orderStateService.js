import OrderModel from "../Models/OrderModel.js";

export const ORDER_STATES = [
  "Placed",
  "Confirmed",
  "Picking",
  "Packed",
  "Assigned",
  "Out for Delivery",
  "Delivered",
  "Cancelled",
];

const ADMIN_TRANSITIONS = {
  Placed: ["Confirmed", "Cancelled"],
  Confirmed: ["Picking", "Cancelled"],
  Picking: ["Packed", "Cancelled"],
  Packed: ["Assigned", "Cancelled"],
  Assigned: ["Out for Delivery", "Cancelled"],
  "Out for Delivery": ["Delivered", "Cancelled"],
};

const DELIVERY_TRANSITIONS = {
  Packed: ["Assigned"],
  Assigned: ["Out for Delivery", "Packed"],
  "Out for Delivery": ["Delivered"],
};

export const transitionOrder = async ({
  orderId,
  to,
  changedBy,
  reason = "",
  actorRole,
  session,
}) => {
  if (!ORDER_STATES.includes(to)) throw new Error("Invalid order state");

  const order = await OrderModel.findById(orderId).session(session);
  if (!order) throw new Error("Order not found");

  const allowed = actorRole === "admin"
    ? ADMIN_TRANSITIONS[order.status] || []
    : actorRole === "user"
      ? ["Placed", "Confirmed"].includes(order.status) && to === "Cancelled"
        ? ["Cancelled"]
        : []
    : actorRole === "deliveryBoy"
      ? DELIVERY_TRANSITIONS[order.status] || []
      : [];

  if (!allowed.includes(to)) {
    throw new Error(`Cannot change order state from ${order.status} to ${to}`);
  }

  const previous = order.status;
  order.status = to;
  order.statusHistory.push({ from: previous, to, changedBy: changedBy || null, reason, changedAt: new Date() });
  await order.save({ session });
  return order;
};

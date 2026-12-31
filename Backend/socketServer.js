import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import UserModel from "./Models/UserModel.js";
import OrderModel from "./Models/OrderModel.js";

let io;

export const emitOrderStatusUpdate = (orderId, status) => {
  if (!io) {
    console.warn("Socket server has not been initialized; status update was not emitted");
    return;
  }
  io.to(orderId.toString()).emit("orderStatusUpdate", {
    orderId: orderId.toString(),
    status,
  });
  if (status === "Delivered") {
    io.to(orderId.toString()).emit("trackingStopped", {
      orderId: orderId.toString(),
    });
  }
};

export const setupSocket = (server) => {
  const corsOrigins = (process.env.CORS_ORIGIN || "http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  io = new Server(server, {
    cors: {
      origin: corsOrigins,
      methods: ["GET", "POST"],
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error("Unauthorized"));

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await UserModel.findById(decoded.id).select("_id role status").lean();
      if (!user || user.status !== "active") return next(new Error("Unauthorized"));

      socket.data.user = { id: String(user._id), role: user.role };
      return next();
    } catch {
      return next(new Error("Unauthorized"));
    }
  });

  io.on("connection", (socket) => {
    console.log("✅ Socket connected:", socket.id);

    // Join order room
    socket.on("joinOrderRoom", async (orderId) => {
      if (!orderId) return;

      try {
        const order = await OrderModel.findById(orderId).select("userId deliveryAgentId").lean();
        if (!order) return;

        const userId = socket.data.user.id;
        const role = socket.data.user.role;
        const allowed =
          role === "admin" ||
          String(order.userId) === userId ||
          (order.deliveryAgentId && String(order.deliveryAgentId) === userId);

        if (!allowed) return;
        socket.join(orderId);
        console.log(`📦 Socket ${socket.id} joined room ${orderId}`);
      } catch {
        socket.emit("socketError", { message: "Unable to join order room" });
      }
    });

    // Receive delivery boy live GPS
    socket.on("deliveryLocation", async ({ orderId, lat, lng } = {}) => {
      if (
        !orderId ||
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        lat < -90 ||
        lat > 90 ||
        lng < -180 ||
        lng > 180
      ) return;

      const order = await OrderModel.findById(orderId).select("deliveryAgentId").lean();
      if (!order || String(order.deliveryAgentId) !== socket.data.user.id) return;
      io.to(orderId).emit("locationUpdate", { orderId, lat, lng });
    });

    // Leave a tracking room without ending tracking for other clients.
    socket.on("leaveOrderRoom", (orderId) => {
      if (!orderId) return;
      socket.leave(orderId);
    });

    // Cleanup on disconnect
    socket.on("disconnect", () => {
      console.log("🔌 Socket disconnected:", socket.id);
    });
  });
};

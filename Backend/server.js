import express from "express";
import crypto from "crypto";
import mongoose from "mongoose";
import cors from "cors";
import helmet from "helmet";
import "dotenv/config";
import connectDB from "./Config/db.js";
import http from "http";
import { setupSocket } from "./socketServer.js";
import userRouter from "./Route/UserRoute.js";
import adminRouter from "./Route/admin/AdminRoute.js";
// import productRouter from "./Route/user/UserProductRoute.js";
import cartRouter from "./Route/user/CartRoute.js";
import UserProductRouter from "./Route/user/UserProductRoute.js";
import orderRouter from "./Route/user/OrderRoute.js";
import addressRouter from "./Route/user/AddressRoute.js";
import deliveryRouter from "./Route/delivery/DeliveryRoute.js";
import shoppingAssistantRouter from "./Route/user/ShoppingAssistantRoute.js";
import storeRouter from "./Route/store/StoreRoute.js";
import { initializeCache, isCacheReady } from "./Services/cacheService.js";
import { ensureAdminUser } from "./Services/adminBootstrap.js";
import { startQueueWorkers } from "./Services/queueService.js";

const app = express();
const PORT = process.env.PORT || 8000;
const server = http.createServer(app);
const corsOrigins = (process.env.CORS_ORIGIN || "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const requestLogger = (req, res, next) => {
  const requestId = crypto.randomUUID();
  const startedAt = Date.now();
  req.requestId = requestId;
  res.setHeader("X-Request-ID", requestId);
  res.on("finish", () => {
    console.log(JSON.stringify({
      level: "info",
      requestId,
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs: Date.now() - startedAt,
    }));
  });
  next();
};

app.use(requestLogger);
app.use(helmet());

app.get("/health", (req, res) => {
  res.json({ success: true, status: "ok", requestId: req.requestId });
});

app.get("/ready", (req, res) => {
  const mongoReady = mongoose.connection.readyState === 1;
  const redisReady = process.env.REDIS_URL ? isCacheReady() : true;
  const ready = mongoReady && redisReady;
  res.status(ready ? 200 : 503).json({
    success: ready,
    status: ready ? "ready" : "not-ready",
    mongo: mongoose.connection.readyState,
    redis: redisReady ? "configured" : "disabled",
  });
});

//connect to database
await connectDB();
await ensureAdminUser();
await initializeCache();
startQueueWorkers();
//setup socket
setupSocket(server);


//middleware
app.use(cors({
  origin: corsOrigins,
  credentials: true,
}));
app.use(express.json({
  verify: (req, res, buf) => {
    if (req.originalUrl === "/api/order/razorpay/webhook") req.rawBody = buf;
  },
}));


//routes
app.use("/api/user", userRouter);
app.use("/api/admin", adminRouter);
app.use("/api/cart", cartRouter);
app.use("/api/products", UserProductRouter);
app.use("/api/product", UserProductRouter);
app.use("/api/order", orderRouter);
app.use("/api/address", addressRouter);
app.use("/api/delivery", deliveryRouter);
app.use("/api/assistant", shoppingAssistantRouter);
app.use("/api/store", storeRouter);

app.use((req, res) => {
  res.status(404).json({ success: false, message: "Route not found", requestId: req.requestId });
});

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const status = error.status || error.statusCode || 500;
  console.error(JSON.stringify({
    level: "error",
    requestId: req.requestId,
    method: req.method,
    path: req.originalUrl,
    statusCode: status,
    message: status === 500 ? "Internal server error" : error.message,
  }));
  res.status(status).json({
    success: false,
    message: status === 500 ? "Internal server error" : error.message,
    requestId: req.requestId,
  });
});


//test route
// app.get("/", (req, res) => {
//   res.send("Hello World!");
// });

server.listen(PORT, () => {
  console.log(`Server + Socket.IO running on port ${PORT}`);
});


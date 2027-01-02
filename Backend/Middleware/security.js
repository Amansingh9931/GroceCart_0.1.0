import { rateLimit } from "express-rate-limit";
import validator from "validator";

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { success: false, message: "Too many authentication attempts. Try again later." },
});

export const otpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { success: false, message: "Too many OTP attempts. Try again later." },
});

export const assistantLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { success: false, message: "Too many assistant requests. Try again later." },
});

export const validateEmailPayload = (req, res, next) => {
  const email = String(req.body?.email || "").trim();
  if (!validator.isEmail(email)) {
    return res.status(400).json({ success: false, message: "A valid email is required." });
  }
  req.body.email = email.toLowerCase();
  return next();
};

export const validateObjectIdPayload = (field) => (req, res, next) => {
  const value = String(req.body?.[field] || req.params?.[field] || "").trim();
  if (!validator.isMongoId(value)) {
    return res.status(400).json({ success: false, message: `A valid ${field} is required.` });
  }
  if (req.body?.[field]) req.body[field] = value;
  return next();
};

export const validateDeliveryPayload = (req, res, next) => {
  const orderId = String(req.body?.orderId || "").trim();
  const otp = req.body?.otp === undefined ? undefined : String(req.body.otp).trim();

  if (!validator.isMongoId(orderId)) {
    return res.status(400).json({ success: false, message: "A valid orderId is required." });
  }
  if (req.path.endsWith("/mark-delivered") && (!/^\d{6}$/.test(otp || ""))) {
    return res.status(400).json({ success: false, message: "A 6-digit delivery OTP is required." });
  }

  req.body.orderId = orderId;
  if (otp !== undefined) req.body.otp = otp;
  return next();
};

export const validateAuthPayload = (req, res, next) => {
  const email = String(req.body?.email || "").trim();
  const password = String(req.body?.password || "");
  const name = String(req.body?.name || "").trim();

  if (!validator.isEmail(email)) {
    return res.status(400).json({ success: false, message: "A valid email is required." });
  }
  if (password.length < 6 || password.length > 128) {
    return res.status(400).json({ success: false, message: "Password must be 6 to 128 characters." });
  }
  if (req.path.endsWith("/signup") && (name.length < 2 || name.length > 100)) {
    return res.status(400).json({ success: false, message: "Name must be 2 to 100 characters." });
  }

  req.body.email = email.toLowerCase();
  return next();
};

import { rateLimit } from "express-rate-limit";
import validator from "validator";

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { success: false, message: "Too many authentication attempts. Try again later." },
});

export const assistantLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { success: false, message: "Too many assistant requests. Try again later." },
});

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

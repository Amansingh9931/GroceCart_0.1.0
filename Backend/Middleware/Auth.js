import jwt from "jsonwebtoken";
import UserModel from "../Models/UserModel.js";

const authUser = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }

  const token = authHeader.split(" ")[1];

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    return res.status(401).json({ success: false, message: "Invalid token" });
  }

  try {
    const user = await UserModel.findById(decoded.id)
      .select("_id role status")
      .lean();

    if (!user) {
      return res.status(401).json({ success: false, message: "User not found" });
    }

    if (user.status !== "active") {
      return res.status(403).json({
        success: false,
        message: "Your account is inactive or banned",
        status: user.status,
      });
    }

    req.user = {
      id: user._id,
      role: user.role,
    };

    next();
  } catch (err) {
    console.error("User auth lookup failed:", err);
    return res.status(500).json({ success: false, message: "Authentication check failed" });
  }
};

export const userAuth = authUser;
export default authUser;

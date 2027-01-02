import jwt from "jsonwebtoken";
import UserModel from "../Models/UserModel.js";

const adminAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "No authorization Login again",
      });
    }

    const token = authHeader.split(" ")[1];

    const token_decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await UserModel.findById(token_decoded.id)
      .select("_id role status")
      .lean();

    if (!user || user.role !== "admin" || user.status !== "active") {
      return res.status(403).json({
        success: false,
        message: "Admin access only",
      });
    }
    req.user = { id: user._id, role: user.role };
    next();
  } catch (err) {
    console.error("adminAuth error:", err);
    return res.status(401).json({ success: false, message: "Invalid or expired admin session. Please log in again." });
  }
};

export default adminAuth;

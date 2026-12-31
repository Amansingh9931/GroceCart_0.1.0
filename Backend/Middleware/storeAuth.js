import jwt from "jsonwebtoken";
import UserModel from "../Models/UserModel.js";

export const storeAuth = (roles) => async (req, res, next) => {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith("Bearer ")) return res.status(401).json({ message: "Unauthorized" });
    const decoded = jwt.verify(header.split(" ")[1], process.env.JWT_SECRET);
    const user = await UserModel.findById(decoded.id).select("_id role status storeId").lean();
    if (!user || user.status !== "active" || !roles.includes(user.role)) {
      return res.status(403).json({ message: "Store access denied" });
    }
    req.user = { id: user._id, role: user.role, storeId: user.storeId };
    next();
  } catch {
    return res.status(401).json({ message: "Invalid or expired session" });
  }
};

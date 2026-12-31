import bcrypt from "bcryptjs";
import UserModel from "../Models/UserModel.js";

export const ensureAdminUser = async () => {
  const email = (process.env.ADMIN_EMAIL || "").toLowerCase().trim();
  const password = process.env.ADMIN_PASSWORD;

  if (!email || !password) {
    throw new Error("ADMIN_EMAIL and ADMIN_PASSWORD are required");
  }

  const existing = await UserModel.findOne({ email });
  if (existing) {
    if (existing.role !== "admin") {
      existing.role = "admin";
      existing.status = "active";
      await existing.save();
    }
    return;
  }

  await UserModel.create({
    name: "Administrator",
    email,
    password: await bcrypt.hash(password, 12),
    role: "admin",
    status: "active",
    authProvider: "manual",
  });
};

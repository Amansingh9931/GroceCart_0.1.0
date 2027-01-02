import express from "express";
import { registerUser, loginUser, googleLogin, updateProfile, requestPasswordReset, resetPassword } from "../Controllers/userController.js";
import Auth from "../Middleware/Auth.js";
import { authLimiter, validateAuthPayload, validateEmailPayload } from "../Middleware/security.js";
const userRouter = express.Router();

// Register user route
userRouter.post("/signup", authLimiter, validateAuthPayload, registerUser);

// Login user route
userRouter.post("/signin", authLimiter, validateAuthPayload, loginUser);
userRouter.post("/login", authLimiter, validateAuthPayload, loginUser);
userRouter.post("/google-signin", authLimiter, googleLogin);

// Password reset routes
userRouter.post("/forgot-password", authLimiter, validateEmailPayload, requestPasswordReset);
userRouter.post("/reset-password", authLimiter, resetPassword);

// pages
userRouter.put("/profile", Auth, updateProfile);

export default userRouter;
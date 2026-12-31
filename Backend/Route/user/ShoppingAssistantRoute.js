import express from "express";
import { chatWithShoppingAssistant } from "../../Controllers/shoppingAssistantController.js";
import { assistantLimiter } from "../../Middleware/security.js";

const router = express.Router();

router.post("/chat", assistantLimiter, chatWithShoppingAssistant);

export default router;

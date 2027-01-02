import express from "express";
import { chatWithShoppingAssistant, recipeToCart, frequentlyBoughtTogether } from "../../Controllers/shoppingAssistantController.js";
import { assistantLimiter } from "../../Middleware/security.js";

const router = express.Router();

router.post("/chat", assistantLimiter, chatWithShoppingAssistant);
router.post("/recipe", assistantLimiter, recipeToCart);
router.get("/frequently-bought/:productId", frequentlyBoughtTogether);

export default router;

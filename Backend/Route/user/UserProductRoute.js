import express from "express";
import { listAllProducts, searchProducts, singleProduct } from "../../Controllers/productController.js";

const router = express.Router();

// Public product listing used by frontend
router.get("/list", listAllProducts);
router.get("/search", searchProducts);

// Single product by id
router.get("/:id", singleProduct);

export default router;

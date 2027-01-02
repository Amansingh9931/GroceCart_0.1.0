import cloudinary from "../Config/cloudinary.js";
import productModel from "../Models/ProductModel.js";
import mongoose from "mongoose";
import { cacheDelete, cacheGet, cacheSet } from "../Services/cacheService.js";
import {
  buildMongoSearchFilters,
  searchCachedCatalogue,
} from "../Services/searchService.js";

const CATALOGUE_CACHE_KEY = "catalogue:mongodb-products:v1";
const CATALOGUE_CACHE_TTL_SECONDS = 300;

const addProduct = async (req, res) => {
  try {

    // console.log("BODY:", req.body);
    // console.log("FILES:", req.files);

    const { name, description, price, category, stock } = req.body;

    // Get all image fields (image1, image2, image3, image4)
    const image1 = req.files.image1 && req.files.image1[0];
    const image2 = req.files.image2 && req.files.image2[0];
    const image3 = req.files.image3 && req.files.image3[0];
    const image4 = req.files.image4 && req.files.image4[0];

    const images = [image1, image2, image3, image4].filter(
      (item) => item !== undefined
    );
    
    if (images.length === 0) {
      return res.status(400).json({ 
        success: false, 
        message: "At least one image is required" 
      });
    }

    let imageUrl = await Promise.all(
      images.map(async (item) => {
        let result = await cloudinary.uploader.upload(item.path, {
          resource_type: "image",
        });
        return result.secure_url;
      })
    );

    const productData = new productModel({
      name,
      description,
      price: Number(price),
      imageUrl: imageUrl,
      category,
      stock: Number(stock) || 0,
      date: Date.now(),
    });

    console.log("Product created:", productData);

    await productData.save();
    await cacheDelete(CATALOGUE_CACHE_KEY);

    res.json({ success: true, message: "Product added successfully" });
  } catch (err) {
    console.error("Add product error:", err);
    res.status(500).json({ success: false, message: err.message || "Failed to add product" });
  }
};

const editProduct = async (req, res) => {
  try {
    const { id } = req.params;
    const product = await productModel.findById(id);

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    // update fields
    const fields = ["name", "description", "category"];
    fields.forEach((f) => {
      if (req.body[f] !== undefined) {
        product[f] = req.body[f];
      }
    });

    if (req.body.price !== undefined) {
      product.price = Number(req.body.price);
    }

    if (req.body.stock !== undefined) {
      product.stock = Number(req.body.stock);
    }

    // upload new images if provided
    if (Array.isArray(req.files) && req.files.length > 0) {
      const newImages = [];
      for (const file of req.files) {
        const result = await cloudinary.uploader.upload(file.path, {
          resource_type: "image",
        });
        newImages.push(result.secure_url);
      }
      product.imageUrl = product.imageUrl.concat(newImages);
    }

    await product.save();
    await cacheDelete(CATALOGUE_CACHE_KEY);

    res.json({
      success: true,
      message: "Product updated successfully",
      product,
    });
  } catch (err) {
    console.error("Edit product error:", err);
    res.status(500).json({
      success: false,
      message: "Failed to edit product",
    });
  }
};


const deleteProduct = async (req, res) => {
  try {
    const { id } = req.params;

    const product = await productModel.findById(id);
    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    await productModel.findByIdAndDelete(id);
    await cacheDelete(CATALOGUE_CACHE_KEY);

    res.json({
      success: true,
      message: "Product deleted successfully",
    });
  } catch (err) {
    console.error("Delete product error:", err);
    res.status(500).json({
      success: false,
      message: "Failed to delete product",
    });
  }
};

const singleProduct = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID",
      });
    }

    const product = await productModel.findById(id);

    // Product not found
    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    res.status(200).json({
      success: true,
      product: {
        _id: product._id,
        name: product.name,
        description: product.description,
        price: product.price,
        imageUrl: product.imageUrl,   
        category: product.category,
        stock: product.stock,
        createdAt: product.date,
      },
    });
  } catch (err) {
    console.error("Single product error:", err);
    res.status(500).json({
      success: false,
      message: "Failed to fetch product",
    });
  }
};


//func for list product
const listProduct = async (req, res) => {
  try {
    const products = await productModel.find({});
    res.json({ success: true, products });
  } catch (err) {
    console.log(err);
    res.json({ success: false, message: err.message });
  }
};


// Public catalogue: products stored in MongoDB.
const listAllProducts = async (req, res) => {
  try {
    const cachedCatalogue = await cacheGet(CATALOGUE_CACHE_KEY);
    if (cachedCatalogue) {
      return res.json({ success: true, products: cachedCatalogue, cached: true });
    }

    // Lean objects avoid Mongoose document hydration for a faster catalogue response.
    const products = await productModel.find({}).lean();
    await cacheSet(CATALOGUE_CACHE_KEY, products, CATALOGUE_CACHE_TTL_SECONDS);
    res.json({ success: true, products, cached: false });
  } catch (err) {
    console.error("List all products error:", err);
    res.status(500).json({ success: false, message: "Failed to load products" });
  }
};

const searchProducts = async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 24));
    const sortBy = String(req.query.sortBy || "featured");
    const searchText = String(req.query.q || "").trim();
    const filters = {
      category: req.query.category,
      minPrice: req.query.minPrice,
      maxPrice: req.query.maxPrice,
      inStock: req.query.inStock,
    };

    if (searchText) {
      const cached = await searchCachedCatalogue({ query: searchText, filters, page, limit, sortBy });
      if (!cached) return res.status(503).json({ success: false, message: "Search unavailable" });
      return res.json({
        success: true,
        ...cached,
        mode: "cached",
        degraded: true,
      });
    }

    const query = buildMongoSearchFilters(filters);
    const sort = sortBy === "price-low"
      ? { price: 1 }
      : sortBy === "price-high"
        ? { price: -1 }
        : sortBy === "name"
          ? { name: 1 }
          : { createdAt: -1 };
    const [products, total] = await Promise.all([
      productModel.find(query).sort(sort).skip((page - 1) * limit).limit(limit).lean(),
      productModel.countDocuments(query),
    ]);
    res.json({
      success: true,
      products,
      pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
      mode: "database",
    });
  } catch (error) {
    console.error("Product search error:", error);
    try {
      const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
      const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 24));
      const cached = await searchCachedCatalogue({
        query: String(req.query.q || "").trim(),
        filters: {
          category: req.query.category,
          minPrice: req.query.minPrice,
          maxPrice: req.query.maxPrice,
          inStock: req.query.inStock,
        },
        page,
        limit,
        sortBy: String(req.query.sortBy || "featured"),
      });
      if (cached) {
        return res.json({ success: true, ...cached, mode: "cached", degraded: true });
      }
    } catch (fallbackError) {
      console.error("Cached product search error:", fallbackError);
    }
    return res.status(503).json({ success: false, message: "Search unavailable" });
  }
};


export {
  addProduct,
  editProduct,
  deleteProduct,
  singleProduct,
  listProduct,
  listAllProducts,
  searchProducts,
};

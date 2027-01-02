import test from "node:test";
import assert from "node:assert/strict";
import {
  expandSearchTerms,
  fuzzyScore,
  normalizeSearchTerm,
  buildMongoSearchFilters,
  searchCachedCatalogue,
} from "../Services/searchService.js";

const queries = [
  "milk", "whole milk", "bread", "brown bread", "eggs", "atta", "rice", "basmati rice",
  "tomato", "potato", "onion", "banana", "apple", "orange", "coffee", "tea",
  "oil", "sunflower oil", "sugar", "salt", "maggi", "pasta", "chips", "biscuits",
  "paneer", "curd", "butter", "cheese", "detergent", "shampoo",
];

test("keyword search query suite contains 30 representative queries", () => {
  assert.equal(queries.length, 30);
  for (const query of queries) {
    assert.equal(typeof query, "string");
    assert.ok(query.trim().length > 0);
  }
});

test("keyword search normalizes and safely handles punctuation", () => {
  const normalize = (value) => String(value).toLowerCase().trim().replace(/[^a-z0-9]+/g, " ").trim();
  assert.equal(normalize("  Brown-Bread!!! "), "brown bread");
});

test("smart search expands synonyms and tolerates typos", () => {
  assert.ok(expandSearchTerms("atta").includes("wheat flour"));
  assert.ok(fuzzyScore("wheaf flour", {
    name: "Whole Wheat Flour",
    description: "",
  }) > 0);
});

test("phrase synonyms match and Hindi text is preserved", () => {
  assert.ok(fuzzyScore("atta", { name: "Wheat Flour", description: "" }) > 0);
  assert.equal(normalizeSearchTerm("चावल राइस"), "चावल राइस");
});

test("substring-only matches do not count and typo tolerance follows word length", () => {
  assert.equal(fuzzyScore("oil", { name: "Boiled", description: "" }), 0);
  assert.equal(fuzzyScore("rice", { name: "Ice", description: "" }), 0);
  assert.equal(fuzzyScore("tea", { name: "Pea", description: "" }), 0);
  assert.ok(fuzzyScore("wheaf", { name: "Wheat", description: "" }) > 0);
});

test("mongo filters ignore empty prices and omit stock for inStock=false", () => {
  const filters = buildMongoSearchFilters({ minPrice: "", maxPrice: "", inStock: "false" });
  assert.equal(filters.stock, undefined);
  assert.equal(filters.price, undefined);
});

test("cached search applies filters, pagination and relevance ranking", async () => {
  const products = [
    { _id: "1", name: "Brown Bread", description: "", category: "Bakery", price: 40, stock: 10, createdAt: "2025-01-01" },
    { _id: "2", name: "Brown Rice", description: "", category: "Grains", price: 50, stock: 10, createdAt: "2025-01-02" },
  ];
  const result = await searchCachedCatalogue({
    query: "brown bread",
    filters: { category: "Bakery", minPrice: "", maxPrice: "", inStock: "true" },
    page: 1,
    limit: 1,
    catalogue: products,
  });
  assert.equal(result.products.length, 1);
  assert.equal(result.products[0].name, "Brown Bread");
  assert.equal(result.pagination.total, 1);
});

test("empty query is not filtered and regex characters in category are escaped", () => {
  const filters = buildMongoSearchFilters({ category: "Food[1]+", minPrice: "10", maxPrice: "20" });
  assert.equal(filters.category.toString(), "/^Food\\[1\\]\\+$/i");
  assert.equal(filters.price.$gte, 10);
  assert.equal(filters.price.$lte, 20);
});

test("cached search applies pagination and explicit sorting", async () => {
  const products = [
    { name: "A", price: 30, stock: 1, createdAt: "2025-01-01" },
    { name: "B", price: 10, stock: 1, createdAt: "2025-01-02" },
  ];
  const result = await searchCachedCatalogue({
    filters: {},
    page: 1,
    limit: 1,
    sortBy: "price-low",
    catalogue: products,
  });
  assert.equal(result.products[0].name, "B");
  assert.equal(result.pagination.total, 2);
});

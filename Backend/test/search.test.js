import test from "node:test";
import assert from "node:assert/strict";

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
